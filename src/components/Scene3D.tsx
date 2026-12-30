import React, { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Canvas, ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { Line, OrbitControls } from '@react-three/drei';
import { Compass, Pencil } from 'lucide-react';
import * as THREE from 'three';
import { MAP_REGISTRY } from '../data/mapRegistry';
import { VEHICLE_SPAWNS } from '../data/vehicleSpawns';
import { useStudioStore } from '../store/useStudioStore';
import { NormalizedPoint, SafeZone } from '../types/studio';
import { WORLD_SIZE_3D, makeId, uvToWorldXZ, worldXZToUV } from '../utils/coords';
import { MapAssets, getOrCreateMapAssets, sampleHeightAt } from '../utils/proceduralMaps';
import { drawingToPolylines } from '../utils/shapeRecognizer';
import { getInterpolatedBlueZone } from '../utils/zoneSimulator';

export interface Scene3DHandle {
  exportPng: () => string | null;
}

/**
 * Compute TRUE 1:1 physical elevation in 3D world units matching in-game PUBG/BGMI terrain
 * (e.g. Erangel 310m / 8000m * 100 = 3.88 units, instead of giant 16-unit exaggerated spikes!).
 * Clamps underwater seafloor smoothly just below seaLevel for clean coastlines.
 */
function getPhysicalMaxUnits(mapId: string): number {
  const def = MAP_REGISTRY[mapId as keyof typeof MAP_REGISTRY];
  if (!def) return 4.2;
  return (def.elevationMaxMeters / def.sizeMeters) * WORLD_SIZE_3D;
}

function getElevationY(assets: MapAssets, u: number, v: number, elevationScale: number): number {
  const rawH = sampleHeightAt(assets, u, v);
  const physMax = getPhysicalMaxUnits(assets.mapId);
  const span = Math.max(0.08, assets.landPeak - assets.seaLevel);
  if (rawH <= assets.seaLevel) {
    // Gentle shallow bathymetry clamped just below ocean surface
    const depth = Math.min(1, (assets.seaLevel - rawH) / 0.14);
    return -depth * 0.45;
  }
  const rel = Math.min(1.15, (rawH - assets.seaLevel) / span);
  return rel * physMax * elevationScale;
}

/** Atmospheric daylight-to-tactical-sky dome matching pubgmaps.gg 3D clarity */
function SkyDome() {
  const shaderMat = useMemo(() => {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#27476b') },
        midColor: { value: new THREE.Color('#648bb3') },
        horizonColor: { value: new THREE.Color('#c2d4e6') },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = mix(horizonColor, midColor, smoothstep(-0.04, 0.28, h));
          col = mix(col, topColor, smoothstep(0.28, 0.85, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }, []);

  useEffect(() => () => shaderMat.dispose(), [shaderMat]);

  return (
    <mesh material={shaderMat}>
      <sphereGeometry args={[320, 32, 20]} />
    </mesh>
  );
}

/** Generate a terrain-conformed 3D ring of points for any safe zone */
function buildTerrainRing(
  zone: { center: NormalizedPoint; radiusNorm: number },
  assets: MapAssets,
  elevationScale: number,
  yOffset = 0.25,
  segments = 96
): [number, number, number][] {
  const pts: [number, number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const u = Math.min(1, Math.max(0, zone.center.u + Math.cos(a) * zone.radiusNorm));
    const v = Math.min(1, Math.max(0, zone.center.v + Math.sin(a) * zone.radiusNorm));
    const { x, z } = uvToWorldXZ({ u, v });
    const y = getElevationY(assets, u, v, elevationScale) + yOffset;
    pts.push([x, y, z]);
  }
  return pts;
}

/** Build crisp canvas badge texture for 3D floating team markers (zero HTML overlay lag!) */
function createBadgeTexture(
  slot: number,
  playerIndex: number,
  tag: string,
  color: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 210;
  canvas.height = 80;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 210, 80);

  // Badge pill
  ctx.fillStyle = 'rgba(11, 14, 20, 0.92)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(8, 14, 194, 52, 26);
  ctx.fill();
  ctx.stroke();

  // Player circle
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(38, 40, 20, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#0B0E14';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`P${playerIndex}`, 38, 41);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`${slot}·${tag}`, 68, 41);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function TerrainMesh({
  assets,
  elevationScale,
  meshRef,
  onDrawStart,
  onDrawMove,
  onDrawEnd,
  onZoneDeploy,
}: {
  assets: MapAssets;
  elevationScale: number;
  meshRef: React.MutableRefObject<THREE.Mesh | null>;
  onDrawStart: (uv: NormalizedPoint) => void;
  onDrawMove: (uv: NormalizedPoint) => void;
  onDrawEnd: () => void;
  onZoneDeploy: (uv: NormalizedPoint) => void;
}) {
  const interaction3DMode = useStudioStore((s) => s.interaction3DMode);
  const zoneDeployPhase = useStudioStore((s) => s.zoneDeployPhase);
  const { gl } = useThree();

  const geometry = useMemo(() => {
    const segs = 224;
    const geo = new THREE.PlaneGeometry(WORLD_SIZE_3D, WORLD_SIZE_3D, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const { u, v } = worldXZToUV(x, z);
      pos.setY(i, getElevationY(assets, u, v, elevationScale));
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }, [assets, elevationScale]);

  const texture = useMemo(() => {
    const src = assets.diffuseImage ?? assets.textureCanvas;
    const tex = new THREE.Texture(src);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }, [assets, gl]);

  const normalMap = useMemo(() => {
    if (!assets.normalImage) return null;
    const nt = new THREE.Texture(assets.normalImage);
    nt.anisotropy = Math.min(4, gl.capabilities.getMaxAnisotropy());
    nt.needsUpdate = true;
    return nt;
  }, [assets.normalImage, gl]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  useEffect(() => {
    return () => {
      normalMap?.dispose();
    };
  }, [normalMap]);

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (zoneDeployPhase !== null) {
      e.stopPropagation();
      onZoneDeploy(worldXZToUV(e.point.x, e.point.z));
      return;
    }
    if (interaction3DMode !== 'draw') return;
    e.stopPropagation();
    const uv = worldXZToUV(e.point.x, e.point.z);
    onDrawStart(uv);
  };

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (interaction3DMode !== 'draw') return;
    e.stopPropagation();
    const uv = worldXZToUV(e.point.x, e.point.z);
    onDrawMove(uv);
  };

  const nStrength = 0.55 * Math.min(2.2, Math.max(0.4, elevationScale));

  return (
    <group>
      <mesh
        ref={meshRef}
        geometry={geometry}
        receiveShadow
        castShadow
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={onDrawEnd}
      >
        <meshStandardMaterial
          map={texture}
          normalMap={normalMap ?? undefined}
          normalScale={new THREE.Vector2(nStrength, nStrength)}
          roughness={0.92}
          metalness={0.02}
        />
      </mesh>
      {/* Clean tactical diorama pedestal underneath island */}
      <mesh position={[0, -1.6, 0]}>
        <boxGeometry args={[WORLD_SIZE_3D + 0.6, 2.3, WORLD_SIZE_3D + 0.6]} />
        <meshStandardMaterial color="#16202e" roughness={0.85} metalness={0.15} />
      </mesh>
    </group>
  );
}

/** Tall semi-transparent glowing Blue Zone cylinder rising from terrain */
function BlueZoneWall({
  center,
  radiusNorm,
  assets,
  elevationScale,
}: {
  center: NormalizedPoint;
  radiusNorm: number;
  assets: MapAssets;
  elevationScale: number;
}) {
  const matRef = useRef<THREE.MeshBasicMaterial>(null);
  const { x, z } = uvToWorldXZ(center);
  const radius3D = Math.max(0.15, radiusNorm * WORLD_SIZE_3D);
  const height = 34;

  const rimPts = useMemo(
    () => buildTerrainRing({ center, radiusNorm }, assets, elevationScale, 0.42, 96),
    [center, radiusNorm, assets, elevationScale]
  );

  useFrame(({ clock }) => {
    if (matRef.current) {
      matRef.current.opacity = 0.20 + Math.sin(clock.elapsedTime * 2.4) * 0.05;
    }
  });

  if (radiusNorm <= 0.0005) return null;

  return (
    <group>
      <mesh position={[x, height / 2 - 2, z]}>
        <cylinderGeometry args={[radius3D, radius3D, height, 72, 1, true]} />
        <meshBasicMaterial
          ref={matRef}
          color="#1D8CFF"
          transparent
          opacity={0.22}
          side={THREE.DoubleSide}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      {/* Terrain-conformed glowing rim on elevation surface */}
      <Line points={rimPts} color="#38BDF8" lineWidth={3.2} transparent opacity={0.92} />
    </group>
  );
}

function TeamMarker3D({
  slot,
  playerIndex,
  tag,
  color,
  position,
  assets,
  elevationScale,
}: {
  slot: number;
  playerIndex: number;
  tag: string;
  color: string;
  position: NormalizedPoint;
  assets: MapAssets;
  elevationScale: number;
}) {
  const { x, z } = uvToWorldXZ(position);
  const baseY = getElevationY(assets, position.u, position.v, elevationScale);
  const tex = useMemo(
    () => createBadgeTexture(slot, playerIndex, tag, color),
    [slot, playerIndex, tag, color]
  );

  useEffect(() => () => tex.dispose(), [tex]);

  return (
    <group position={[x, baseY, z]}>
      {/* Ground anchor ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.12, 0]}>
        <ringGeometry args={[0.5, 0.9, 24]} />
        <meshBasicMaterial color={color} side={THREE.DoubleSide} />
      </mesh>
      {/* Vertical tactical stem */}
      <mesh position={[0, 2.5, 0]}>
        <cylinderGeometry args={[0.08, 0.08, 5, 8]} />
        <meshBasicMaterial color={color} transparent opacity={0.85} />
      </mesh>
      {/* Floating Sprite Badge */}
      <sprite position={[0, 5.8, 0]} scale={[5.6, 2.15, 1]}>
        <spriteMaterial map={tex} transparent depthTest={false} />
      </sprite>
    </group>
  );
}

function ZoneRings3D({
  zones,
  activePhase,
  showAll,
  assets,
  elevationScale,
}: {
  zones: SafeZone[];
  activePhase: number;
  showAll: boolean;
  assets: MapAssets;
  elevationScale: number;
}) {
  const items = useMemo(() => {
    const filtered = showAll
      ? zones
      : zones.filter((z) => z.phase === activePhase || z.phase === activePhase + 1);
    return filtered.map((z) => ({
      zone: z,
      pts:
        z.phase === 9 || z.radiusNorm <= 0
          ? null
          : buildTerrainRing(z, assets, elevationScale, z.phase === activePhase + 1 ? 0.35 : 0.22),
    }));
  }, [zones, activePhase, showAll, assets, elevationScale]);

  return (
    <group>
      {items.map(({ zone, pts }) => {
        if (!pts) {
          const { x, z } = uvToWorldXZ(zone.center);
          const y = getElevationY(assets, zone.center.u, zone.center.v, elevationScale) + 0.35;
          return (
            <group key={`z3d-${zone.phase}`} position={[x, y, z]}>
              <mesh>
                <cylinderGeometry args={[0.12, 0.12, 12, 12]} />
                <meshBasicMaterial color="#FF2E54" transparent opacity={0.85} />
              </mesh>
              <mesh rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.6, 1.05, 24]} />
                <meshBasicMaterial color="#FF2E54" side={THREE.DoubleSide} />
              </mesh>
            </group>
          );
        }
        const isNext = zone.phase === activePhase + 1;
        const isActive = zone.phase === activePhase;
        return (
          <Line
            key={`z3d-${zone.phase}`}
            points={pts}
            color={isNext ? '#FFFFFF' : isActive ? '#38BDF8' : '#94A3B8'}
            lineWidth={isNext ? 2.8 : isActive ? 2.4 : 1.1}
            transparent
            opacity={isNext ? 1 : isActive ? 0.9 : 0.42}
          />
        );
      })}
    </group>
  );
}

function SceneContent({
  exportRef,
  dropHandlerRef,
}: {
  exportRef: React.MutableRefObject<(() => string | null) | null>;
  dropHandlerRef: React.MutableRefObject<((clientX: number, clientY: number) => NormalizedPoint | null) | null>;
}) {
  const { gl, scene, camera } = useThree();
  const terrainMeshRef = useRef<THREE.Mesh | null>(null);

  const mapId = useStudioStore((s) => s.mapId);
  const mapVersion = useStudioStore((s) => s.mapAssetVersion[s.mapId]);
  const elevationScale = useStudioStore((s) => s.elevationScale);
  const safeZones = useStudioStore((s) => s.safeZones);
  const activePhase = useStudioStore((s) => s.activePhase);
  const simProgress = useStudioStore((s) => s.simProgress);
  const zoneDisplay = useStudioStore((s) => s.zoneDisplay);
  const drawings = useStudioStore((s) => s.drawings);
  const planePath = useStudioStore((s) => s.planePath);
  const teamConfigs = useStudioStore((s) => s.teamConfigs);
  const teamMarkers = useStudioStore((s) => s.teamMarkers);
  const rulers = useStudioStore((s) => s.rulers);
  const layers = useStudioStore((s) => s.layers);
  const interaction3DMode = useStudioStore((s) => s.interaction3DMode);
  const color = useStudioStore((s) => s.color);
  const strokeWidth = useStudioStore((s) => s.strokeWidth);
  const opacity = useStudioStore((s) => s.opacity);
  const strokeStyle = useStudioStore((s) => s.strokeStyle);
  const addDrawing = useStudioStore((s) => s.addDrawing);
  const setZoneManual = useStudioStore((s) => s.setZoneManual);
  const zoneDeployPhase = useStudioStore((s) => s.zoneDeployPhase);

  const [draftPts, setDraftPts] = useState<NormalizedPoint[]>([]);
  const draftPtsRef = useRef<NormalizedPoint[]>([]);
  const drawingActiveRef = useRef(false);

  const commit3DStroke = useRef<() => void>(() => {});
  commit3DStroke.current = () => {
    if (!drawingActiveRef.current) return;
    drawingActiveRef.current = false;
    const pts = draftPtsRef.current;
    if (pts.length >= 2) {
      addDrawing({
        id: makeId('fh3d'),
        kind: 'freehand',
        points: pts,
        color,
        strokeWidth,
        opacity,
        strokeStyle: strokeStyle === 'highlighter' ? 'solid' : strokeStyle,
      });
    }
    draftPtsRef.current = [];
    setDraftPts([]);
  };

  useEffect(() => {
    const onUp = () => commit3DStroke.current();
    window.addEventListener('pointerup', onUp);
    return () => window.removeEventListener('pointerup', onUp);
  }, []);

  const assets = useMemo(() => {
    void mapVersion;
    return getOrCreateMapAssets(mapId);
  }, [mapId, mapVersion]);

  useEffect(() => {
    exportRef.current = () => {
      gl.render(scene, camera);
      return gl.domElement.toDataURL('image/png');
    };
    dropHandlerRef.current = (clientX: number, clientY: number) => {
      const mesh = terrainMeshRef.current;
      if (!mesh) return null;
      const rect = gl.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObject(mesh, false);
      if (hits.length > 0) {
        return worldXZToUV(hits[0].point.x, hits[0].point.z);
      }
      return null;
    };
  }, [gl, scene, camera, exportRef, dropHandlerRef]);

  const blueState = useMemo(
    () => getInterpolatedBlueZone(safeZones, activePhase, simProgress),
    [safeZones, activePhase, simProgress]
  );

  // Terrain-draped 3D polylines for every drawing in the single-source-of-truth store
  const drapedDrawings = useMemo(() => {
    if (!layers.drawings.visible) return [];
    const lines: Array<{ id: string; pts: [number, number, number][]; color: string; width: number; opacity: number }> = [];
    for (const d of drawings) {
      const polylines = drawingToPolylines(d);
      polylines.forEach((poly, idx) => {
        if (poly.length < 2) return;
        // Subdivide long segments so lines hug hills instead of cutting through peaks!
        const dense: NormalizedPoint[] = [];
        for (let i = 0; i < poly.length - 1; i++) {
          const a = poly[i];
          const b = poly[i + 1];
          const dist = Math.hypot(b.u - a.u, b.v - a.v);
          const steps = Math.max(1, Math.min(24, Math.ceil(dist / 0.015)));
          for (let s = 0; s < steps; s++) {
            const t = s / steps;
            dense.push({ u: a.u + (b.u - a.u) * t, v: a.v + (b.v - a.v) * t });
          }
        }
        dense.push(poly[poly.length - 1]);
        const pts3D = dense.map((p): [number, number, number] => {
          const { x, z } = uvToWorldXZ(p);
          return [x, getElevationY(assets, p.u, p.v, elevationScale) + 0.32, z];
        });
        lines.push({
          id: `${d.id}-${idx}`,
          pts: pts3D,
          color: d.color,
          width: Math.max(1.8, d.strokeWidth * 0.65),
          opacity: d.opacity,
        });
      });
    }
    return lines;
  }, [drawings, layers.drawings.visible, assets, elevationScale]);

  const draft3D = useMemo(() => {
    if (draftPts.length < 2) return null;
    return draftPts.map((p): [number, number, number] => {
      const { x, z } = uvToWorldXZ(p);
      return [x, getElevationY(assets, p.u, p.v, elevationScale) + 0.42, z];
    });
  }, [draftPts, assets, elevationScale]);

  const handleDrawStart = (uv: NormalizedPoint) => {
    drawingActiveRef.current = true;
    draftPtsRef.current = [uv];
    setDraftPts([uv]);
  };

  const handleDrawMove = (uv: NormalizedPoint) => {
    if (!drawingActiveRef.current) return;
    const prev = draftPtsRef.current;
    const last = prev[prev.length - 1];
    if (last && Math.hypot(uv.u - last.u, uv.v - last.v) < 0.005) return;
    const next = [...prev, uv];
    draftPtsRef.current = next;
    setDraftPts(next);
  };

  const handleDrawEnd = () => {
    commit3DStroke.current();
  };

  // 3D draped tactical grid (when Grid layer visible)
  const drapedGridLines = useMemo(() => {
    if (!layers.grid.visible) return [];
    const divs = MAP_REGISTRY[mapId].gridDivisions;
    const lines: [number, number, number][][] = [];
    const samples = 24;
    for (let i = 1; i < divs; i++) {
      const c = i / divs;
      const vert: [number, number, number][] = [];
      const horiz: [number, number, number][] = [];
      for (let s = 0; s <= samples; s++) {
        const t = s / samples;
        const pV = uvToWorldXZ({ u: c, v: t });
        vert.push([pV.x, getElevationY(assets, c, t, elevationScale) + 0.08, pV.z]);
        const pH = uvToWorldXZ({ u: t, v: c });
        horiz.push([pH.x, getElevationY(assets, t, c, elevationScale) + 0.08, pH.z]);
      }
      lines.push(vert, horiz);
    }
    return lines;
  }, [layers.grid.visible, mapId, assets, elevationScale]);

  const vehicleSpawns3D = useMemo(() => {
    if (!layers.vehicles.visible) return [];
    return (VEHICLE_SPAWNS[mapId] ?? []).map((vs) => {
      const { x, z } = uvToWorldXZ({ u: vs.u, v: vs.v });
      const y = getElevationY(assets, vs.u, vs.v, elevationScale) + 0.28;
      return { ...vs, x, y, z };
    });
  }, [layers.vehicles.visible, mapId, assets, elevationScale]);

  // Flat ocean sits precisely at y = 0 (calibrated physical sea level)
  const waterY = 0;
  const maxUnits = getPhysicalMaxUnits(mapId) * elevationScale;

  return (
    <>
      <SkyDome />
      <color attach="background" args={['#6e93b8']} />
      <fog attach="fog" args={['#a9c1d9', 155, 330]} />

      {/* Natural pubgmaps.gg-style daylight hemisphere + sun lighting */}
      <hemisphereLight args={['#d8ecff', '#3a4a3c', 1.05]} />
      <ambientLight intensity={0.28} color="#ffffff" />
      <directionalLight
        position={[-65, 90, -50]}
        intensity={1.65}
        color="#fff6e5"
        castShadow
      />
      <directionalLight position={[55, 35, 65]} intensity={0.42} color="#93c5fd" />

      {/* Heightmap Displaced Terrain with Real Normal Maps */}
      <TerrainMesh
        assets={assets}
        elevationScale={elevationScale}
        meshRef={terrainMeshRef}
        onDrawStart={handleDrawStart}
        onDrawMove={handleDrawMove}
        onDrawEnd={handleDrawEnd}
        onZoneDeploy={(uv) => {
          if (zoneDeployPhase !== null) setZoneManual(zoneDeployPhase, uv, true);
        }}
      />

      {/* Crisp Translucent Ocean Surface at calibrated seaLevel = y 0 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, waterY - 0.03, 0]}>
        <planeGeometry args={[WORLD_SIZE_3D + 0.1, WORLD_SIZE_3D + 0.1]} />
        <meshStandardMaterial
          color="#104963"
          transparent
          opacity={0.42}
          roughness={0.14}
          metalness={0.5}
          depthWrite={false}
        />
      </mesh>

      {/* Draped Tactical Grid Lines */}
      {drapedGridLines.map((pts, i) => (
        <Line key={`g3d-${i}`} points={pts} color="#e2e8f0" lineWidth={0.75} transparent opacity={0.24} />
      ))}

      {/* 3D Vehicle Spawns */}
      {vehicleSpawns3D.map((vs) => (
        <mesh key={vs.id} position={[vs.x, vs.y, vs.z]}>
          {vs.type === 'garage' ? (
            <boxGeometry args={[0.72, 0.55, 0.72]} />
          ) : (
            <sphereGeometry args={[vs.type === 'boat' ? 0.36 : 0.32, 10, 10]} />
          )}
          <meshStandardMaterial
            color={vs.type === 'garage' ? '#F59E0B' : vs.type === 'boat' ? '#38BDF8' : '#84CC16'}
            emissive={vs.type === 'garage' ? '#F59E0B' : vs.type === 'boat' ? '#0EA5E9' : '#65A30D'}
            emissiveIntensity={0.45}
            roughness={0.4}
          />
        </mesh>
      ))}

      {/* Safe Zones (Glowing Blue Zone Cylinder + Terrain-Conformed Rings) */}
      {layers.zones.visible && (
        <>
          <ZoneRings3D
            zones={safeZones}
            activePhase={activePhase}
            showAll={!zoneDisplay.activeAndNextOnly}
            assets={assets}
            elevationScale={elevationScale}
          />
          {zoneDisplay.showBlueZoneTint && (
            <BlueZoneWall
              center={blueState.center}
              radiusNorm={blueState.radiusNorm}
              assets={assets}
              elevationScale={elevationScale}
            />
          )}
        </>
      )}

      {/* Plane Path Elevated Trajectory */}
      {layers.plane.visible && planePath && (() => {
        const s = uvToWorldXZ(planePath.start);
        const e = uvToWorldXZ(planePath.end);
        const y = maxUnits + 9;
        const midX = (s.x + e.x) / 2;
        const midZ = (s.z + e.z) / 2;
        return (
          <group>
            <Line
              points={[
                [s.x, y, s.z],
                [e.x, y, e.z],
              ]}
              color="#FDE047"
              lineWidth={2.6}
              dashed
              dashSize={2.4}
              gapSize={1.4}
            />
            <mesh position={[midX, y, midZ]}>
              <coneGeometry args={[1.4, 3.8, 4]} />
              <meshStandardMaterial color="#FACC15" emissive="#F59E0B" emissiveIntensity={0.6} />
            </mesh>
          </group>
        );
      })()}

      {/* Terrain-Draped Ruler Lines */}
      {rulers.map((r) => {
        if (r.points.length < 2) return null;
        const pts: [number, number, number][] = [];
        for (let i = 0; i < r.points.length - 1; i++) {
          const a = r.points[i];
          const b = r.points[i + 1];
          const steps = 16;
          for (let s = 0; s < steps; s++) {
            const t = s / steps;
            const u = a.u + (b.u - a.u) * t;
            const v = a.v + (b.v - a.v) * t;
            const { x, z } = uvToWorldXZ({ u, v });
            pts.push([x, getElevationY(assets, u, v, elevationScale) + 0.45, z]);
          }
        }
        const last = r.points[r.points.length - 1];
        const lxz = uvToWorldXZ(last);
        pts.push([lxz.x, getElevationY(assets, last.u, last.v, elevationScale) + 0.45, lxz.z]);
        return <Line key={r.id} points={pts} color="#FACC15" lineWidth={2.4} dashed dashSize={1.2} gapSize={0.8} />;
      })}

      {/* Terrain-Draped Drawings / Annotations */}
      {drapedDrawings.map((ln) => (
        <Line
          key={ln.id}
          points={ln.pts}
          color={ln.color}
          lineWidth={ln.width}
          transparent
          opacity={ln.opacity}
        />
      ))}

      {/* Active 3D Freehand Draw Preview */}
      {draft3D && <Line points={draft3D} color={color} lineWidth={3} />}

      {/* 3D Team Slot Beacons */}
      {layers.teams.visible &&
        teamMarkers.map((tm) => {
          const cfg = teamConfigs.find((t) => t.slot === tm.slot) ?? teamConfigs[0];
          return (
            <TeamMarker3D
              key={tm.id}
              slot={tm.slot}
              playerIndex={tm.playerIndex}
              tag={cfg.tag}
              color={cfg.color}
              position={tm.position}
              assets={assets}
              elevationScale={elevationScale}
            />
          );
        })}

      <OrbitControls
        makeDefault
        enabled={interaction3DMode === 'orbit'}
        enableDamping
        dampingFactor={0.07}
        maxPolarAngle={Math.PI * 0.48}
        minDistance={18}
        maxDistance={175}
      />
    </>
  );
}

export const Scene3D = React.forwardRef<Scene3DHandle>(function Scene3D(_, ref) {
  const mapId = useStudioStore((s) => s.mapId);
  const interaction3DMode = useStudioStore((s) => s.interaction3DMode);
  const elevationScale = useStudioStore((s) => s.elevationScale);
  const zoneDeployPhase = useStudioStore((s) => s.zoneDeployPhase);
  const showHUD = useStudioStore((s) => s.showHUD);
  const setInteraction3DMode = useStudioStore((s) => s.setInteraction3DMode);
  const setElevationScale = useStudioStore((s) => s.setElevationScale);
  const addTeamMarker = useStudioStore((s) => s.addTeamMarker);

  const exportFnRef = useRef<(() => string | null) | null>(null);
  const dropHandlerRef = useRef<((clientX: number, clientY: number) => NormalizedPoint | null) | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  useImperativeHandle(ref, () => ({
    exportPng: () => (exportFnRef.current ? exportFnRef.current() : null),
  }));

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.dataTransfer.types.includes('application/x-bgmi-team-slot')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (!isDragOver) setIsDragOver(true);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    setIsDragOver(false);
    const slotRaw = e.dataTransfer.getData('application/x-bgmi-team-slot');
    if (!slotRaw) return;
    e.preventDefault();
    const slot = parseInt(slotRaw, 10);
    if (!Number.isFinite(slot) || slot < 1 || slot > 16) return;
    const uv = dropHandlerRef.current?.(e.clientX, e.clientY);
    if (uv) {
      addTeamMarker(slot, uv);
    }
  };

  return (
    <div
      className={`relative w-full h-full bg-[#385b7f] touch-canvas ${
        isDragOver ? 'ring-2 ring-inset ring-cyan-400' : ''
      }`}
      onDragOver={handleDragOver}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
    >
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 62, 74], fov: 42, near: 0.5, far: 600 }}
        gl={{ preserveDrawingBuffer: true, antialias: true }}
      >
        <SceneContent exportRef={exportFnRef} dropHandlerRef={dropHandlerRef} />
      </Canvas>

      {zoneDeployPhase !== null && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-4 py-1.5 rounded-full bg-cyan-500 text-[#0B0E14] font-mono text-xs font-bold shadow-[0_0_20px_rgba(6,182,212,0.6)]">
          Click terrain to deploy &amp; fix Circle {zoneDeployPhase}
        </div>
      )}

      {/* 3D Mode Controls Overlay (hidden in Zen draw mode, thumb-friendly on mobile) */}
      {showHUD && (
        <div className="absolute bottom-16 md:bottom-20 safe-left md:left-16 z-20 flex flex-wrap items-center gap-1.5 max-w-[92vw]">
          <div className="glass-panel rounded-xl p-1 flex items-center gap-1">
            <button
              onClick={() => setInteraction3DMode('orbit')}
              className={`px-2 md:px-2.5 py-1.5 rounded-lg flex items-center gap-1 text-[10px] md:text-[11px] font-medium transition active:scale-95 ${
                interaction3DMode === 'orbit'
                  ? 'bg-amber-500 text-[#0B0E14] font-semibold'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              Orbit
            </button>
            <button
              onClick={() => setInteraction3DMode('draw')}
              className={`px-2 md:px-2.5 py-1.5 rounded-lg flex items-center gap-1 text-[10px] md:text-[11px] font-medium transition active:scale-95 ${
                interaction3DMode === 'draw'
                  ? 'bg-cyan-500 text-[#0B0E14] font-semibold'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" />
              Draw
            </button>
          </div>

          <div className="glass-panel rounded-xl px-2.5 py-1.5 flex items-center gap-1.5 text-[10px] font-mono text-slate-300">
            <span>RELIEF</span>
            <input
              type="range"
              min={0.5}
              max={3.5}
              step={0.1}
              value={elevationScale}
              onChange={(e) => setElevationScale(Number(e.target.value))}
              className="w-16 md:w-20 tactical-slider"
            />
            <span className="text-amber-400">
              {elevationScale === 1 ? '1.0×' : `${elevationScale.toFixed(1)}×`}
            </span>
          </div>

          <div className="hidden lg:block glass-panel rounded-xl px-2.5 py-1.5 text-[10px] font-mono text-slate-400">
            {MAP_REGISTRY[mapId].name.toUpperCase()} • MAX {MAP_REGISTRY[mapId].elevationMaxMeters}m
          </div>
        </div>
      )}
    </div>
  );
});
