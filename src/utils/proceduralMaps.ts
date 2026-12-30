import { MAP_REGISTRY } from '../data/mapRegistry';
import { MapId } from '../types/studio';
import { clamp01 } from './coords';

export interface MapAssets {
  mapId: MapId;
  textureCanvas: HTMLCanvasElement;
  /** Optional native Image source (4K WebP official map or custom upload) for zero-bloat crisp rendering */
  diffuseImage?: HTMLImageElement;
  /** Optional tangent-space normal map matching the official/generated heightmap */
  normalImage?: HTMLImageElement;
  heightmapCanvas: HTMLCanvasElement;
  heightData: Float32Array; // gridSize * gridSize normalized [0..1]
  waterMask: Uint8Array; // gridSize * gridSize (1 = water, 0 = land)
  gridSize: number;
  seaLevel: number;
  /** Calibrated peak height in raw heightData (so flat maps like Sanhok keep true proportions) */
  landPeak: number;
  isOfficialDiffuse: boolean;
  isOfficialHeightmap: boolean;
  isCustomDiffuse: boolean;
  isCustomHeightmap: boolean;
  version: number; // bump to notify Konva/Three texture updates
}

const HEIGHT_GRID = 256;
const TEXTURE_SIZE = 1024;

/** Fast deterministic hash -> [0, 1] */
function hash2(ix: number, iy: number, seed: number): number {
  let n = ix * 374761393 + iy * 668265263 + seed * 1442695041;
  n = (n ^ (n >> 13)) * 1274126177;
  n = n ^ (n >> 16);
  return (n >>> 0) / 4294967295;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smoothstep(x - ix);
  const fy = smoothstep(y - iy);
  const v00 = hash2(ix, iy, seed);
  const v10 = hash2(ix + 1, iy, seed);
  const v01 = hash2(ix, iy + 1, seed);
  const v11 = hash2(ix + 1, iy + 1, seed);
  const i1 = v00 + (v10 - v00) * fx;
  const i2 = v01 + (v11 - v01) * fx;
  return i1 + (i2 - i1) * fy;
}

function fbm(x: number, y: number, seed: number, octaves = 5): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += valueNoise(x * freq, y * freq, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return val / norm;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const k = clamp01(t);
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
}

/** Distance from point (u, v) to line segment (ax, ay)-(bx, by) */
function distToSegment(
  u: number,
  v: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-8) return Math.hypot(u - ax, v - ay);
  const t = clamp01(((u - ax) * dx + (v - ay) * dy) / lenSq);
  return Math.hypot(u - (ax + t * dx), v - (ay + t * dy));
}

function gaussian(u: number, v: number, cu: number, cv: number, rx: number, ry: number): number {
  const du = (u - cu) / rx;
  const dv = (v - cv) / ry;
  return Math.exp(-(du * du + dv * dv));
}

/** Compute deterministic elevation [0..1] and water flag per BGMI map silhouette */
function evaluateTerrain(mapId: MapId, u: number, v: number): { h: number; seaLevel: number } {
  if (mapId === 'erangel') {
    const seaLevel = 0.29;
    const base = fbm(u * 4.5, v * 4.5, 101, 5);
    const ridge = 1 - Math.abs(fbm(u * 7.2, v * 7.2, 207, 4) * 2 - 1);
    const detail = fbm(u * 14, v * 14, 309, 3);

    // Main north-central island
    const mainMask = Math.max(
      gaussian(u, v, 0.49, 0.39, 0.42, 0.29) * 1.15,
      gaussian(u, v, 0.28, 0.50, 0.20, 0.22) * 0.9,
      gaussian(u, v, 0.72, 0.46, 0.22, 0.20) * 0.9
    );
    // Sosnovka Military Island in south
    const southIsland = gaussian(u, v, 0.55, 0.80, 0.26, 0.115) * 1.12;
    // Slight northern cliff & Stalber mountain
    const stalber = gaussian(u, v, 0.69, 0.16, 0.12, 0.08) * 0.42;
    const georgopolRidge = gaussian(u, v, 0.30, 0.33, 0.10, 0.06) * 0.25;
    const milRidge = gaussian(u, v, 0.53, 0.85, 0.15, 0.05) * 0.28;

    let h =
      Math.max(mainMask, southIsland) * 0.58 +
      base * 0.28 +
      ridge * 0.16 +
      detail * 0.07 +
      stalber +
      georgopolRidge +
      milRidge -
      0.16;

    // Carve coastal borders cleanly
    const edgeDist = Math.min(u, 1 - u, v, 1 - v);
    if (edgeDist < 0.08) {
      h *= smoothstep(edgeDist / 0.08);
    }

    // Carve eastern/central river
    const riverY = 0.28 + Math.sin(u * 9.5 + 0.4) * 0.035 + (u - 0.5) * 0.28;
    if (u > 0.10 && u < 0.62) {
      const dr = Math.abs(v - riverY);
      if (dr < 0.022) h -= (1 - dr / 0.022) * 0.34;
    }
    // Channel between main island and Sosnovka
    const chanY = 0.695 + Math.sin(u * 12) * 0.015;
    if (u > 0.28 && u < 0.82) {
      const dc = Math.abs(v - chanY);
      if (dc < 0.038) h -= (1 - dc / 0.038) * 0.45;
    }

    return { h: clamp01(h), seaLevel };
  }

  if (mapId === 'miramar') {
    const seaLevel = 0.20;
    const base = fbm(u * 4.2, v * 4.2, 412, 5);
    const mesa = Math.pow(fbm(u * 6.5, v * 6.5, 519, 4), 1.35);
    const canyon = 1 - Math.abs(fbm(u * 9.0, v * 9.0, 613, 3) * 2 - 1);

    // Huge mainland block with coastal cutout in SE corner
    const land = gaussian(u, v, 0.46, 0.46, 0.55, 0.54) * 1.15;
    const seBay = gaussian(u, v, 0.90, 0.88, 0.24, 0.22) * 0.55;
    const swBay = gaussian(u, v, 0.12, 0.92, 0.17, 0.13) * 0.42;
    const northPeak = gaussian(u, v, 0.55, 0.14, 0.20, 0.10) * 0.36;
    const centralPlateau = gaussian(u, v, 0.48, 0.45, 0.18, 0.14) * 0.18;
    const ridgeNW = gaussian(u, v, 0.20, 0.26, 0.16, 0.12) * 0.30;
    // Southern island near Valle del Mar
    const prisonIsland = gaussian(u, v, 0.82, 0.86, 0.065, 0.05) * 0.52;

    let h =
      Math.max(land * 0.52 - seBay - swBay, prisonIsland) +
      base * 0.26 +
      mesa * 0.28 +
      canyon * 0.10 +
      northPeak +
      centralPlateau +
      ridgeNW -
      0.10;

    // Slight terracing effect for desert mesas
    h = h + Math.sin(h * 16) * 0.012;

    return { h: clamp01(h), seaLevel };
  }

  if (mapId === 'sanhok') {
    const seaLevel = 0.31;
    const base = fbm(u * 5.2, v * 5.2, 701, 5);
    const detail = fbm(u * 13, v * 13, 733, 3);

    // Classic 3-island lush layout (North-West, East, South)
    const nwIsland = gaussian(u, v, 0.37, 0.35, 0.27, 0.24) * 1.1;
    const eastIsland = gaussian(u, v, 0.72, 0.48, 0.22, 0.29) * 1.05;
    const southIsland = gaussian(u, v, 0.46, 0.76, 0.28, 0.17) * 1.05;
    const bootcampHill = gaussian(u, v, 0.48, 0.47, 0.08, 0.08) * 0.24;
    const quarryDip = gaussian(u, v, 0.48, 0.72, 0.06, 0.05) * 0.16;

    let h =
      Math.max(nwIsland, eastIsland, southIsland) * 0.62 +
      base * 0.28 +
      detail * 0.09 +
      bootcampHill -
      quarryDip -
      0.15;

    // Winding jungle river channels splitting the 3 islands
    const r1 = distToSegment(u, v, 0.56, 0.14, 0.58, 0.56) + Math.sin(v * 20) * 0.012;
    if (r1 < 0.036) h -= (1 - r1 / 0.036) * 0.38;
    const r2 = distToSegment(u, v, 0.18, 0.61, 0.78, 0.63) + Math.sin(u * 18) * 0.014;
    if (r2 < 0.032) h -= (1 - r2 / 0.032) * 0.36;

    const edgeDist = Math.min(u, 1 - u, v, 1 - v);
    if (edgeDist < 0.07) h *= smoothstep(edgeDist / 0.07);

    return { h: clamp01(h), seaLevel };
  }

  if (mapId === 'vikendi') {
    const seaLevel = 0.26;
    const base = fbm(u * 4.8, v * 4.8, 821, 5);
    const alpine = 1 - Math.abs(fbm(u * 8.0, v * 8.0, 887, 4) * 2 - 1);

    const island = gaussian(u, v, 0.50, 0.50, 0.43, 0.40) * 1.15;
    const mountKreznic = gaussian(u, v, 0.42, 0.49, 0.09, 0.08) * 0.42;
    const northMountains = gaussian(u, v, 0.56, 0.18, 0.22, 0.10) * 0.36;
    const eastRidge = gaussian(u, v, 0.80, 0.52, 0.10, 0.18) * 0.30;

    let h =
      island * 0.55 +
      base * 0.26 +
      alpine * 0.20 +
      mountKreznic +
      northMountains +
      eastRidge -
      0.13;

    // Signature winding river cutting Vikendi north-to-south
    const rx = 0.48 + Math.sin(v * 11 + 0.3) * 0.065;
    const dr = Math.abs(u - rx);
    if (dr < 0.03 && v > 0.18 && v < 0.88) {
      h -= (1 - dr / 0.03) * 0.32;
    }

    const edgeDist = Math.min(u, 1 - u, v, 1 - v);
    if (edgeDist < 0.08) h *= smoothstep(edgeDist / 0.08);

    return { h: clamp01(h), seaLevel };
  }

  // Rondo: lush terraced eastern valley with river delta & high perimeter peaks
  const seaLevel = 0.22;
  const base = fbm(u * 4.6, v * 4.6, 947, 5);
  const terrace = 1 - Math.abs(fbm(u * 6.8, v * 6.8, 991, 4) * 2 - 1);
  const mainland = gaussian(u, v, 0.50, 0.50, 0.50, 0.48) * 1.05;
  const northWestPeaks = gaussian(u, v, 0.22, 0.22, 0.16, 0.14) * 0.34;
  const southEastPeaks = gaussian(u, v, 0.82, 0.78, 0.15, 0.14) * 0.28;
  const jadenaBasin = gaussian(u, v, 0.72, 0.24, 0.12, 0.10) * 0.14;

  let h =
    mainland * 0.52 +
    base * 0.24 +
    terrace * 0.18 +
    northWestPeaks +
    southEastPeaks -
    jadenaBasin -
    0.07;

  // River running diagonally across southern Rondo
  const ry = 0.72 + Math.sin(u * 8.5) * 0.055;
  const dr = Math.abs(v - ry);
  if (dr < 0.025 && u > 0.14 && u < 0.88) {
    h -= (1 - dr / 0.025) * 0.32;
  }
  const edgeDist = Math.min(u, 1 - u, v, 1 - v);
  if (edgeDist < 0.05) h *= smoothstep(edgeDist / 0.05);

  return { h: clamp01(h), seaLevel };
}

function drawRoadsAndCompounds(
  ctx: CanvasRenderingContext2D,
  mapId: MapId,
  heightData: Float32Array,
  seaLevel: number
) {
  const def = MAP_REGISTRY[mapId];
  const pal = def.palette;
  const compounds = def.compounds;

  // Build nearest-neighbor road graph (2-3 edges per compound)
  const drawnEdges = new Set<string>();
  const edges: Array<[number, number]> = [];
  for (let i = 0; i < compounds.length; i++) {
    const a = compounds[i];
    const neighbors = compounds
      .map((b, j) => ({ j, d: Math.hypot(a.u - b.u, a.v - b.v) }))
      .filter((n) => n.j !== i && n.d < 0.27)
      .sort((x, y) => x.d - y.d)
      .slice(0, a.tier === 'major' ? 3 : 2);
    for (const n of neighbors) {
      const key = i < n.j ? `${i}-${n.j}` : `${n.j}-${i}`;
      if (!drawnEdges.has(key)) {
        drawnEdges.add(key);
        edges.push([i, n.j]);
      }
    }
  }

  const drawPathPass = (stroke: string, width: number, dashed = false) => {
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (dashed) ctx.setLineDash([4, 6]);
    for (const [i, j] of edges) {
      const a = compounds[i];
      const b = compounds[j];
      const mx = (a.u + b.u) / 2;
      const my = (a.v + b.v) / 2;
      // Subtle deterministic curve midpoint perpendicular to segment
      const perpX = -(b.v - a.v);
      const perpY = b.u - a.u;
      const bend = (hash2(i, j, 55) - 0.5) * 0.16;
      const cx = (mx + perpX * bend) * TEXTURE_SIZE;
      const cy = (my + perpY * bend) * TEXTURE_SIZE;

      ctx.beginPath();
      ctx.moveTo(a.u * TEXTURE_SIZE, a.v * TEXTURE_SIZE);
      ctx.quadraticCurveTo(cx, cy, b.u * TEXTURE_SIZE, b.v * TEXTURE_SIZE);
      ctx.stroke();
    }
    ctx.restore();
  };

  // Road casing + warm road core
  drawPathPass(pal.roadOutline, 4.2);
  drawPathPass(pal.road, 2.2);

  // Subtle bridge decks for Erangel Military Island
  if (mapId === 'erangel') {
    const bridges: Array<[number, number, number, number]> = [
      [0.42, 0.65, 0.43, 0.74],
      [0.68, 0.64, 0.67, 0.73],
    ];
    for (const [x1, y1, x2, y2] of bridges) {
      ctx.save();
      ctx.strokeStyle = '#36393f';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(x1 * TEXTURE_SIZE, y1 * TEXTURE_SIZE);
      ctx.lineTo(x2 * TEXTURE_SIZE, y2 * TEXTURE_SIZE);
      ctx.stroke();
      ctx.strokeStyle = '#9CA3AF';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(x1 * TEXTURE_SIZE, y1 * TEXTURE_SIZE);
      ctx.lineTo(x2 * TEXTURE_SIZE, y2 * TEXTURE_SIZE);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Draw believable compound building footprints around every named POI
  for (let i = 0; i < compounds.length; i++) {
    const c = compounds[i];
    const gx = Math.min(HEIGHT_GRID - 1, Math.floor(c.u * (HEIGHT_GRID - 1)));
    const gy = Math.min(HEIGHT_GRID - 1, Math.floor(c.v * (HEIGHT_GRID - 1)));
    const elev = heightData[gy * HEIGHT_GRID + gx];
    if (elev < seaLevel - 0.05) continue;

    const count = c.tier === 'major' ? 16 : 7;
    const spread = c.tier === 'major' ? 28 : 13;
    const baseAngle = hash2(i, 7, 99) * Math.PI;

    ctx.save();
    ctx.translate(c.u * TEXTURE_SIZE, c.v * TEXTURE_SIZE);
    ctx.rotate(baseAngle);

    // Subtle urban apron
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, spread * 1.15);
    grad.addColorStop(0, 'rgba(28, 25, 23, 0.34)');
    grad.addColorStop(1, 'rgba(28, 25, 23, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, spread * 1.15, 0, Math.PI * 2);
    ctx.fill();

    for (let b = 0; b < count; b++) {
      const ox = (hash2(i, b, 11) - 0.5) * spread * 1.6;
      const oy = (hash2(i, b, 23) - 0.5) * spread * 1.6;
      const bw = 3.5 + hash2(i, b, 37) * (c.tier === 'major' ? 8.5 : 5);
      const bh = 3.0 + hash2(i, b, 41) * (c.tier === 'major' ? 6.5 : 4.2);

      ctx.fillStyle = 'rgba(15, 18, 22, 0.65)';
      ctx.fillRect(ox + 1.1, oy + 1.1, bw, bh);
      ctx.fillStyle = pal.urban;
      ctx.fillRect(ox, oy, bw, bh);
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.16)';
      ctx.lineWidth = 0.6;
      ctx.strokeRect(ox, oy, bw, bh);
    }
    ctx.restore();
  }
}

/** Generate procedural high-detail tactical map texture + matching heightmap & water mask */
export function generateProceduralMapAssets(mapId: MapId): MapAssets {
  const def = MAP_REGISTRY[mapId];
  const pal = def.palette;

  const heightData = new Float32Array(HEIGHT_GRID * HEIGHT_GRID);
  const waterMask = new Uint8Array(HEIGHT_GRID * HEIGHT_GRID);
  let seaLevel = 0.25;

  // 1. Populate height grid & water mask
  for (let y = 0; y < HEIGHT_GRID; y++) {
    const v = y / (HEIGHT_GRID - 1);
    for (let x = 0; x < HEIGHT_GRID; x++) {
      const u = x / (HEIGHT_GRID - 1);
      const res = evaluateTerrain(mapId, u, v);
      seaLevel = res.seaLevel;
      const idx = y * HEIGHT_GRID + x;
      heightData[idx] = res.h;
      waterMask[idx] = res.h < res.seaLevel ? 1 : 0;
    }
  }

  // 2. Render grayscale heightmap canvas
  const heightmapCanvas = document.createElement('canvas');
  heightmapCanvas.width = HEIGHT_GRID;
  heightmapCanvas.height = HEIGHT_GRID;
  const hctx = heightmapCanvas.getContext('2d')!;
  const hImg = hctx.createImageData(HEIGHT_GRID, HEIGHT_GRID);
  for (let i = 0; i < heightData.length; i++) {
    const val = Math.round(heightData[i] * 255);
    const p = i * 4;
    hImg.data[p] = val;
    hImg.data[p + 1] = val;
    hImg.data[p + 2] = val;
    hImg.data[p + 3] = 255;
  }
  hctx.putImageData(hImg, 0, 0);

  // 3. Render rich hillshaded 1024x1024 tactical diffuse texture
  const textureCanvas = document.createElement('canvas');
  textureCanvas.width = TEXTURE_SIZE;
  textureCanvas.height = TEXTURE_SIZE;
  const ctx = textureCanvas.getContext('2d')!;
  const img = ctx.createImageData(TEXTURE_SIZE, TEXTURE_SIZE);

  const cWaterDeep = hexToRgb(pal.waterDeep);
  const cWaterShallow = hexToRgb(pal.waterShallow);
  const cSand = hexToRgb(pal.sand);
  const cLow = hexToRgb(pal.lowland);
  const cMid = hexToRgb(pal.midland);
  const cHigh = hexToRgb(pal.highland);
  const cPeak = hexToRgb(pal.peak);
  const cForest = hexToRgb(pal.forest);

  const sampleGrid = (u: number, v: number): number => {
    const gx = clamp01(u) * (HEIGHT_GRID - 1);
    const gy = clamp01(v) * (HEIGHT_GRID - 1);
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const x1 = Math.min(HEIGHT_GRID - 1, x0 + 1);
    const y1 = Math.min(HEIGHT_GRID - 1, y0 + 1);
    const fx = gx - x0;
    const fy = gy - y0;
    const h00 = heightData[y0 * HEIGHT_GRID + x0];
    const h10 = heightData[y0 * HEIGHT_GRID + x1];
    const h01 = heightData[y1 * HEIGHT_GRID + x0];
    const h11 = heightData[y1 * HEIGHT_GRID + x1];
    const top = h00 + (h10 - h00) * fx;
    const bot = h01 + (h11 - h01) * fx;
    return top + (bot - top) * fy;
  };

  const du = 1 / TEXTURE_SIZE;
  const stepN = 2.0 / HEIGHT_GRID;

  for (let py = 0; py < TEXTURE_SIZE; py++) {
    const v = py * du;
    for (let px = 0; px < TEXTURE_SIZE; px++) {
      const u = px * du;
      const h = sampleGrid(u, v);

      let rgb: [number, number, number];
      if (h < seaLevel) {
        const depthT = clamp01(h / Math.max(seaLevel, 0.01));
        rgb = lerpRgb(cWaterDeep, cWaterShallow, Math.pow(depthT, 1.55));
        // Subtle foam ring along shoreline
        if (h > seaLevel - 0.014) {
          rgb = lerpRgb(rgb, [168, 212, 224], 0.32);
        }
      } else {
        const rel = clamp01((h - seaLevel) / Math.max(1 - seaLevel, 0.01));
        if (rel < 0.06) {
          rgb = lerpRgb(cSand, cLow, rel / 0.06);
        } else if (rel < 0.38) {
          rgb = lerpRgb(cLow, cMid, (rel - 0.06) / 0.32);
        } else if (rel < 0.72) {
          rgb = lerpRgb(cMid, cHigh, (rel - 0.38) / 0.34);
        } else {
          rgb = lerpRgb(cHigh, cPeak, (rel - 0.72) / 0.28);
        }

        // Micro canopy / vegetation texture patches
        const veg = fbm(u * 38, v * 38, 1301 + mapId.charCodeAt(0), 2);
        if (veg > 0.62 && rel > 0.08 && rel < 0.62) {
          rgb = lerpRgb(rgb, cForest, (veg - 0.62) * 1.45);
        }

        // NW directional hillshade for realistic relief depth on 2D tactical map
        const hL = sampleGrid(u - stepN, v);
        const hR = sampleGrid(u + stepN, v);
        const hU = sampleGrid(u, v - stepN);
        const hD = sampleGrid(u, v + stepN);
        const dx = (hR - hL) * 16;
        const dy = (hD - hU) * 16;
        const shade = clamp01(0.76 - (dx * 0.65 + dy * 0.75) * 0.52);
        const factor = 0.62 + shade * 0.62;
        rgb = [rgb[0] * factor, rgb[1] * factor, rgb[2] * factor];

        // Subtle topographic contour lines every ~0.10 elevation step
        const contourMod = (rel * 10) % 1;
        if (contourMod < 0.045 && rel > 0.08) {
          rgb = [rgb[0] * 0.87, rgb[1] * 0.87, rgb[2] * 0.87];
        }
      }

      // Faint fine grain so terrain never looks plastic
      const grain = (hash2(px, py, 777) - 0.5) * 6;
      const idx = (py * TEXTURE_SIZE + px) * 4;
      img.data[idx] = Math.min(255, Math.max(0, rgb[0] + grain));
      img.data[idx + 1] = Math.min(255, Math.max(0, rgb[1] + grain));
      img.data[idx + 2] = Math.min(255, Math.max(0, rgb[2] + grain));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // 4. Overlay roads, bridges, and compound building clusters
  drawRoadsAndCompounds(ctx, mapId, heightData, seaLevel);

  // 5. Subtle outer vignette for tactical contrast
  const vig = ctx.createRadialGradient(
    TEXTURE_SIZE / 2,
    TEXTURE_SIZE / 2,
    TEXTURE_SIZE * 0.36,
    TEXTURE_SIZE / 2,
    TEXTURE_SIZE / 2,
    TEXTURE_SIZE * 0.74
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(7,10,16,0.28)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);

  return {
    mapId,
    textureCanvas,
    heightmapCanvas,
    heightData,
    waterMask,
    gridSize: HEIGHT_GRID,
    seaLevel,
    landPeak: 1.0,
    isOfficialDiffuse: false,
    isOfficialHeightmap: false,
    isCustomDiffuse: false,
    isCustomHeightmap: false,
    version: 1,
  };
}

/** Bilinearly sample terrain height in [0, 1] at normalized (u, v) */
export function sampleHeightAt(assets: MapAssets | null | undefined, u: number, v: number): number {
  if (!assets) return 0;
  const { heightData, gridSize } = assets;
  const gx = clamp01(u) * (gridSize - 1);
  const gy = clamp01(v) * (gridSize - 1);
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const x1 = Math.min(gridSize - 1, x0 + 1);
  const y1 = Math.min(gridSize - 1, y0 + 1);
  const fx = gx - x0;
  const fy = gy - y0;
  const h00 = heightData[y0 * gridSize + x0];
  const h10 = heightData[y0 * gridSize + x1];
  const h01 = heightData[y1 * gridSize + x0];
  const h11 = heightData[y1 * gridSize + x1];
  return (h00 + (h10 - h00) * fx) * (1 - fy) + (h01 + (h11 - h01) * fx) * fy;
}

export function isWaterAt(assets: MapAssets | null | undefined, u: number, v: number): boolean {
  if (!assets) return false;
  const x = Math.min(assets.gridSize - 1, Math.max(0, Math.round(clamp01(u) * (assets.gridSize - 1))));
  const y = Math.min(assets.gridSize - 1, Math.max(0, Math.round(clamp01(v) * (assets.gridSize - 1))));
  return assets.waterMask[y * assets.gridSize + x] === 1;
}

/** Extract heightData + waterMask from an uploaded grayscale heightmap image */
export function extractHeightDataFromImage(
  img: HTMLImageElement,
  seaLevelOverride?: number,
  normalizeRange = false
): {
  heightmapCanvas: HTMLCanvasElement;
  heightData: Float32Array;
  waterMask: Uint8Array;
  seaLevel: number;
} {
  const heightmapCanvas = document.createElement('canvas');
  heightmapCanvas.width = HEIGHT_GRID;
  heightmapCanvas.height = HEIGHT_GRID;
  const ctx = heightmapCanvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, HEIGHT_GRID, HEIGHT_GRID);
  const raw = ctx.getImageData(0, 0, HEIGHT_GRID, HEIGHT_GRID).data;
  const lums = new Float32Array(HEIGHT_GRID * HEIGHT_GRID);
  let minL = 1;
  let maxL = 0;
  for (let i = 0; i < lums.length; i++) {
    const p = i * 4;
    const lum = (0.299 * raw[p] + 0.587 * raw[p + 1] + 0.114 * raw[p + 2]) / 255;
    lums[i] = lum;
    if (lum < minL) minL = lum;
    if (lum > maxL) maxL = lum;
  }

  const range = normalizeRange ? Math.max(0.05, maxL - minL) : 1;
  const offset = normalizeRange ? minL : 0;
  const rawSea = seaLevelOverride ?? 0.12;
  const seaLevel = clamp01((rawSea - offset) / range);

  const heightData = new Float32Array(HEIGHT_GRID * HEIGHT_GRID);
  const waterMask = new Uint8Array(HEIGHT_GRID * HEIGHT_GRID);
  for (let i = 0; i < heightData.length; i++) {
    const h = clamp01((lums[i] - offset) / range);
    heightData[i] = h;
    waterMask[i] = h < seaLevel ? 1 : 0;
  }
  return { heightmapCanvas, heightData, waterMask, seaLevel };
}

export function imageToCanvas(img: HTMLImageElement, maxDim = 2048): HTMLCanvasElement {
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1024, img.naturalHeight || 1024));
  const w = Math.max(64, Math.round((img.naturalWidth || 1024) * scale));
  const h = Math.max(64, Math.round((img.naturalHeight || 1024) * scale));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0, w, h);
  return c;
}

export function loadImageFromDataUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = url;
  });
}

const mapCache = new Map<MapId, MapAssets>();

export function getOrCreateMapAssets(mapId: MapId): MapAssets {
  const existing = mapCache.get(mapId);
  if (existing) return existing;
  const created = generateProceduralMapAssets(mapId);
  mapCache.set(mapId, created);
  return created;
}

export function replaceCachedMapAssets(assets: MapAssets): void {
  mapCache.set(assets.mapId, assets);
}

export function resetCachedMapAssets(mapId: MapId): MapAssets {
  const fresh = generateProceduralMapAssets(mapId);
  fresh.version = (mapCache.get(mapId)?.version ?? 0) + 1;
  mapCache.set(mapId, fresh);
  return fresh;
}

const OFFICIAL_HEIGHT_CALIBRATION: Record<
  MapId,
  { seaLevel: number; landPeak: number }
> = {
  // Calibrated directly against diffuse water/land pixels on the 4K official scans
  erangel: { seaLevel: 0.485, landPeak: 0.91 },
  miramar: { seaLevel: 0.47, landPeak: 0.98 },
  sanhok: { seaLevel: 0.488, landPeak: 0.625 },
  // Vikendi Reborn & Rondo heightmaps generated from the official 4K scans (flood-filled sea = 0)
  vikendi: { seaLevel: 0.08, landPeak: 0.72 },
  rondo: { seaLevel: 0.08, landPeak: 0.78 },
};

const loadingOfficialSet = new Set<MapId>();

/**
 * Load bundled official 4K WebP map (from Krafton/PUBG api-assets 8K source),
 * official/aligned grayscale heightmap, and matching tangent-space normal map.
 * Falls back smoothly to procedural assets if unavailable, and never overwrites custom uploads.
 */
export async function loadOfficialMapAssets(mapId: MapId): Promise<MapAssets | null> {
  if (loadingOfficialSet.has(mapId)) return null;
  const current = getOrCreateMapAssets(mapId);
  if (current.isOfficialDiffuse && current.isOfficialHeightmap && current.normalImage) {
    return current;
  }

  loadingOfficialSet.add(mapId);
  try {
    let updated = { ...current };
    let changed = false;

    if (!current.isCustomDiffuse && !current.isOfficialDiffuse) {
      try {
        const img = await loadImageFromDataUrl(`/maps/${mapId}-4k.webp`);
        const latest = getOrCreateMapAssets(mapId);
        if (!latest.isCustomDiffuse) {
          updated = {
            ...latest,
            diffuseImage: img,
            textureCanvas: imageToCanvas(img, 4096),
            isOfficialDiffuse: true,
          };
          changed = true;
        }
      } catch {
        // keep procedural diffuse fallback
      }
    }

    const cal = OFFICIAL_HEIGHT_CALIBRATION[mapId];
    if (cal && !current.isCustomHeightmap && !current.isOfficialHeightmap) {
      try {
        const hImg = await loadImageFromDataUrl(`/maps/${mapId}-height.png`);
        const latest = changed ? updated : getOrCreateMapAssets(mapId);
        if (!latest.isCustomHeightmap) {
          // Keep raw calibrated scale relative to seaLevel & landPeak (no jagged stretching!)
          const extracted = extractHeightDataFromImage(hImg, cal.seaLevel, false);
          updated = {
            ...latest,
            heightmapCanvas: extracted.heightmapCanvas,
            heightData: extracted.heightData,
            waterMask: extracted.waterMask,
            seaLevel: extracted.seaLevel,
            landPeak: cal.landPeak,
            isOfficialHeightmap: true,
          };
          changed = true;
        }
      } catch {
        // keep procedural heightmap fallback
      }
    }

    if (!current.isCustomHeightmap && !current.normalImage) {
      try {
        const nImg = await loadImageFromDataUrl(`/maps/${mapId}-normal.png`);
        const latest = changed ? updated : getOrCreateMapAssets(mapId);
        updated = { ...latest, normalImage: nImg };
        changed = true;
      } catch {
        // normal map optional
      }
    }

    if (changed) {
      updated.version = current.version + 1;
      mapCache.set(mapId, updated);
      return updated;
    }
    return null;
  } finally {
    loadingOfficialSet.delete(mapId);
  }
}
