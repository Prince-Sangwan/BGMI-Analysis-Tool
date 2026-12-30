import { MAP_REGISTRY } from '../data/mapRegistry';
import { MapId, NormalizedPoint } from '../types/studio';

/** Logical world size of the 3D terrain plane in Three.js units */
export const WORLD_SIZE_3D = 100;

/** Reference pixel resolution for 2D Konva stroke width scaling */
export const REF_MAP_PX = 1024;

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function clampUV(p: NormalizedPoint): NormalizedPoint {
  return { u: clamp01(p.u), v: clamp01(p.v) };
}

export function uvToMeters(p: NormalizedPoint, mapId: MapId): { x: number; y: number } {
  const size = MAP_REGISTRY[mapId].sizeMeters;
  return { x: p.u * size, y: p.v * size };
}

export function metersToUV(x: number, y: number, mapId: MapId): NormalizedPoint {
  const size = MAP_REGISTRY[mapId].sizeMeters;
  return { u: clamp01(x / size), v: clamp01(y / size) };
}

/** Convert normalized (u, v) to 3D world XZ coordinates centered at (0, 0) */
export function uvToWorldXZ(p: NormalizedPoint): { x: number; z: number } {
  return {
    x: (p.u - 0.5) * WORLD_SIZE_3D,
    z: (p.v - 0.5) * WORLD_SIZE_3D,
  };
}

/** Convert 3D world XZ coordinates back to normalized (u, v) */
export function worldXZToUV(x: number, z: number): NormalizedPoint {
  return {
    u: clamp01(x / WORLD_SIZE_3D + 0.5),
    v: clamp01(z / WORLD_SIZE_3D + 0.5),
  };
}

/** Compute tactical grid code e.g. "E4" (letters A-H columns, numbers 1-8 rows) */
export function getGridLabel(p: NormalizedPoint, mapId: MapId): string {
  const divisions = MAP_REGISTRY[mapId].gridDivisions;
  const col = Math.min(divisions - 1, Math.max(0, Math.floor(p.u * divisions)));
  const row = Math.min(divisions - 1, Math.max(0, Math.floor(p.v * divisions)));
  const colChar = String.fromCharCode(65 + col);
  return `${colChar}${row + 1}`;
}

export function formatCoordReadout(p: NormalizedPoint, mapId: MapId): string {
  const grid = getGridLabel(p, mapId);
  const { x, y } = uvToMeters(p, mapId);
  return `${grid} | ${Math.round(x)}m, ${Math.round(y)}m`;
}

/** Distance in normalized units */
export function distUV(a: NormalizedPoint, b: NormalizedPoint): number {
  const du = a.u - b.u;
  const dv = a.v - b.v;
  return Math.hypot(du, dv);
}

/** Real-world distance in meters between two normalized points */
export function distanceMeters(a: NormalizedPoint, b: NormalizedPoint, mapId: MapId): number {
  return distUV(a, b) * MAP_REGISTRY[mapId].sizeMeters;
}

export function polylineLengthMeters(points: NormalizedPoint[], mapId: MapId): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += distanceMeters(points[i - 1], points[i], mapId);
  }
  return total;
}

/** BGMI travel speeds (m/s) for rotation timing estimates */
export const TRAVEL_SPEEDS = {
  foot: 6.3, // Sprint unarmed/light ~22.7 km/h
  uaz: 22.8, // Offroad UAZ ~82 km/h
  dacia: 25.0, // Sedan Dacia ~90 km/h
  buggy: 27.2, // Buggy ~98 km/h
};

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m > 0 ? `${m}m ${rem}s` : `${rem}s`;
}

export function getTravelTimes(meters: number) {
  return {
    foot: formatDuration(meters / TRAVEL_SPEEDS.foot),
    uaz: formatDuration(meters / TRAVEL_SPEEDS.uaz),
    dacia: formatDuration(meters / TRAVEL_SPEEDS.dacia),
    buggy: formatDuration(meters / TRAVEL_SPEEDS.buggy),
  };
}

/** Clamp a circle center so it stays strictly within its parent circle */
export function clampCircleInsideParent(
  center: NormalizedPoint,
  radius: number,
  parentCenter: NormalizedPoint,
  parentRadius: number
): NormalizedPoint {
  const maxOffset = Math.max(0, parentRadius - radius);
  const du = center.u - parentCenter.u;
  const dv = center.v - parentCenter.v;
  const d = Math.hypot(du, dv);
  if (d <= maxOffset || d < 1e-9) {
    return clampUV(center);
  }
  const scale = maxOffset / d;
  return clampUV({
    u: parentCenter.u + du * scale,
    v: parentCenter.v + dv * scale,
  });
}

/** Clamp Circle 1 center so most/all of the zone lies inside map bounds */
export function clampCircle1InMap(center: NormalizedPoint, radius: number): NormalizedPoint {
  const margin = Math.min(0.49, Math.max(0.05, radius * 0.68));
  return {
    u: Math.min(1 - margin, Math.max(margin, center.u)),
    v: Math.min(1 - margin, Math.max(margin, center.v)),
  };
}

export function makeId(prefix = 'obj'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
