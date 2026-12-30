import { getZoneSpecs } from '../data/mapRegistry';
import { MapId, NormalizedPoint, SafeZone, ShiftMode } from '../types/studio';
import { clamp01, clampCircle1InMap, clampCircleInsideParent, distUV } from './coords';

export interface WaterSampler {
  isWater: (u: number, v: number) => boolean;
}

/** Create a deterministic default safe zone sequence centered reasonably on land */
export function createInitialZones(mapId: MapId): SafeZone[] {
  const specs = getZoneSpecs(mapId);
  const centerSeed: Record<MapId, NormalizedPoint> = {
    erangel: { u: 0.49, v: 0.46 },
    miramar: { u: 0.47, v: 0.49 },
    sanhok: { u: 0.50, v: 0.50 },
    vikendi: { u: 0.50, v: 0.49 },
    rondo: { u: 0.50, v: 0.48 },
  };

  let prevCenter = clampCircle1InMap(centerSeed[mapId], specs[0].radiusNorm);
  return specs.map((spec, idx) => {
    if (idx === 0) {
      return { phase: spec.phase, center: { ...prevCenter }, radiusNorm: spec.radiusNorm };
    }
    const prevR = specs[idx - 1].radiusNorm;
    const maxShift = Math.max(0, prevR - spec.radiusNorm);
    const angle = idx * 1.65 + (mapId === 'erangel' ? 0.4 : 1.1);
    const factor = idx < 4 ? 0.38 : 0.48;
    const rawCenter = {
      u: prevCenter.u + Math.cos(angle) * maxShift * factor,
      v: prevCenter.v + Math.sin(angle) * maxShift * factor,
    };
    const center = clampCircleInsideParent(rawCenter, spec.radiusNorm, prevCenter, prevR);
    prevCenter = center;
    return {
      phase: spec.phase,
      center,
      radiusNorm: spec.radiusNorm,
    };
  });
}

/**
 * Sample fraction of points inside a circle that fall on water.
 * Lower score means more playable dry land.
 */
function waterRatioInCircle(
  center: NormalizedPoint,
  radius: number,
  sampler: WaterSampler
): number {
  let hits = 0;
  const total = 17;
  if (sampler.isWater(center.u, center.v)) hits += 3; // strongly penalize center in water
  const rings = radius > 0.02 ? [0.4, 0.8] : [];
  let samples = 3;
  for (const rf of rings) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const u = clamp01(center.u + Math.cos(a) * radius * rf);
      const v = clamp01(center.v + Math.sin(a) * radius * rf);
      if (sampler.isWater(u, v)) hits += 1;
      samples += 1;
    }
  }
  return Math.min(1, hits / Math.max(samples, total * 0.6));
}

/**
 * Generate a full C1–C9 esports sequence with optional shift style & water avoidance.
 * Any circle with `locked: true` in `existingZones` is preserved untouched, and
 * subsequent unlocked circles are shifted strictly inside the fixed parent!
 */
export function generateZones(
  mapId: MapId,
  mode: ShiftMode,
  avoidWater: boolean,
  waterSampler?: WaterSampler,
  existingZones?: SafeZone[]
): SafeZone[] {
  const specs = getZoneSpecs(mapId);
  const zones: SafeZone[] = [];

  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i];
    const prevExisting = existingZones?.[i];
    if (prevExisting?.locked) {
      zones.push({
        phase: prevExisting.phase,
        center: { ...prevExisting.center },
        radiusNorm: prevExisting.radiusNorm,
        locked: true,
      });
      continue;
    }

    let bestCenter: NormalizedPoint = { u: 0.5, v: 0.5 };
    let bestPenalty = Infinity;
    const attempts = avoidWater && waterSampler ? 55 : 1;

    if (i === 0) {
      const margin = Math.min(0.45, Math.max(0.18, spec.radiusNorm * 0.72));
      for (let a = 0; a < attempts; a++) {
        const candidate = clampCircle1InMap(
          {
            u: margin + Math.random() * (1 - 2 * margin),
            v: margin + Math.random() * (1 - 2 * margin),
          },
          spec.radiusNorm
        );
        const penalty =
          avoidWater && waterSampler
            ? waterRatioInCircle(candidate, spec.radiusNorm, waterSampler)
            : 0;
        if (penalty < bestPenalty) {
          bestPenalty = penalty;
          bestCenter = candidate;
          if (penalty < 0.08) break;
        }
      }
    } else {
      const prev = zones[i - 1];
      const maxShift = Math.max(0, prev.radiusNorm - spec.radiusNorm);
      // Maintain a consistent hard-shift edge bias when mode === 'hard'
      const baseAngle =
        mode === 'hard' && i > 1
          ? Math.atan2(
              prev.center.v - (zones[i - 2]?.center.v ?? 0.5),
              prev.center.u - (zones[i - 2]?.center.u ?? 0.5)
            )
          : Math.random() * Math.PI * 2;

      for (let a = 0; a < attempts; a++) {
        let angle = Math.random() * Math.PI * 2;
        let distFactor = Math.sqrt(Math.random());

        if (mode === 'center') {
          distFactor = 0.05 + Math.random() * 0.25;
        } else if (mode === 'hard') {
          // Pull aggressively toward the boundary edge
          const spread = a === 0 ? 0.65 : 1.45;
          angle = baseAngle + (Math.random() - 0.5) * spread;
          distFactor = 0.72 + Math.random() * 0.27;
        } else {
          // Balanced SUPER/BGIS random shift
          distFactor = 0.15 + Math.random() * 0.78;
        }

        const candidate = clampCircleInsideParent(
          {
            u: prev.center.u + Math.cos(angle) * maxShift * distFactor,
            v: prev.center.v + Math.sin(angle) * maxShift * distFactor,
          },
          spec.radiusNorm,
          prev.center,
          prev.radiusNorm
        );

        let penalty = 0;
        if (avoidWater && waterSampler) {
          penalty = waterRatioInCircle(candidate, spec.radiusNorm, waterSampler);
          if (waterSampler.isWater(candidate.u, candidate.v)) penalty += 0.5;
        }

        if (penalty < bestPenalty) {
          bestPenalty = penalty;
          bestCenter = candidate;
          if (penalty < 0.03) break;
        }
      }
    }

    zones.push({
      phase: spec.phase,
      center: bestCenter,
      radiusNorm: spec.radiusNorm,
      locked: false,
    });
  }

  return zones;
}

/**
 * Shift ONLY the single target phase (default: next unlocked circle after activePhase)
 * inside its parent circle, leaving all earlier / locked circles untouched.
 */
export function shiftSingleZone(
  existingZones: SafeZone[],
  targetPhase: number,
  mapId: MapId,
  mode: ShiftMode,
  avoidWater: boolean,
  waterSampler?: WaterSampler
): SafeZone[] {
  const idx = targetPhase - 1;
  if (idx < 0 || idx >= existingZones.length) return existingZones;
  const specs = getZoneSpecs(mapId);
  const spec = specs[idx];
  const radius = spec.radiusNorm;

  const updated = existingZones.map((z) => ({ ...z, center: { ...z.center } }));
  const attempts = avoidWater && waterSampler ? 55 : 1;
  let bestCenter = updated[idx].center;
  let bestPenalty = Infinity;

  if (idx === 0) {
    const margin = Math.min(0.45, Math.max(0.18, radius * 0.72));
    for (let a = 0; a < attempts; a++) {
      const candidate = clampCircle1InMap(
        {
          u: margin + Math.random() * (1 - 2 * margin),
          v: margin + Math.random() * (1 - 2 * margin),
        },
        radius
      );
      const penalty =
        avoidWater && waterSampler ? waterRatioInCircle(candidate, radius, waterSampler) : 0;
      if (penalty < bestPenalty) {
        bestPenalty = penalty;
        bestCenter = candidate;
        if (penalty < 0.08) break;
      }
    }
  } else {
    const prev = updated[idx - 1];
    const maxShift = Math.max(0, prev.radiusNorm - radius);
    for (let a = 0; a < attempts; a++) {
      const angle = Math.random() * Math.PI * 2;
      const distFactor =
        mode === 'center'
          ? 0.05 + Math.random() * 0.25
          : mode === 'hard'
          ? 0.72 + Math.random() * 0.27
          : 0.15 + Math.random() * 0.78;
      const candidate = clampCircleInsideParent(
        {
          u: prev.center.u + Math.cos(angle) * maxShift * distFactor,
          v: prev.center.v + Math.sin(angle) * maxShift * distFactor,
        },
        radius,
        prev.center,
        prev.radiusNorm
      );
      let penalty = 0;
      if (avoidWater && waterSampler) {
        penalty = waterRatioInCircle(candidate, radius, waterSampler);
        if (waterSampler.isWater(candidate.u, candidate.v)) penalty += 0.5;
      }
      if (penalty < bestPenalty) {
        bestPenalty = penalty;
        bestCenter = candidate;
        if (penalty < 0.03) break;
      }
    }
  }

  updated[idx] = { ...updated[idx], center: bestCenter, locked: false };
  // Cascade unlocked children inside the new target center
  for (let i = idx + 1; i < updated.length; i++) {
    if (updated[i].locked) continue;
    const prev = updated[i - 1];
    const curr = updated[i];
    const maxOffset = Math.max(0, prev.radiusNorm - curr.radiusNorm);
    if (distUV(curr.center, prev.center) > maxOffset) {
      curr.center = clampCircleInsideParent(curr.center, curr.radiusNorm, prev.center, prev.radiusNorm);
    }
  }
  return updated;
}

/**
 * Update a single zone's center and optionally enforce strict containment across
 * child circles (C_N+1..C9) and parent circles (C1..C_N-1).
 */
export function moveZoneWithConstraints(
  zones: SafeZone[],
  phase: number,
  newCenter: NormalizedPoint,
  freePlacement: boolean
): SafeZone[] {
  const idx = phase - 1;
  if (idx < 0 || idx >= zones.length) return zones;

  const updated = zones.map((z) => ({ ...z, center: { ...z.center } }));
  const target = updated[idx];

  if (freePlacement) {
    target.center = {
      u: clamp01(newCenter.u),
      v: clamp01(newCenter.v),
    };
    return updated;
  }

  if (idx === 0) {
    target.center = clampCircle1InMap(newCenter, target.radiusNorm);
  } else {
    const parent = updated[idx - 1];
    target.center = clampCircleInsideParent(
      newCenter,
      target.radiusNorm,
      parent.center,
      parent.radiusNorm
    );
  }

  // Cascade forward: pull every child circle inside its parent if pushed outside
  for (let i = idx + 1; i < updated.length; i++) {
    const prev = updated[i - 1];
    const curr = updated[i];
    const maxOffset = Math.max(0, prev.radiusNorm - curr.radiusNorm);
    if (distUV(curr.center, prev.center) > maxOffset) {
      curr.center = clampCircleInsideParent(
        curr.center,
        curr.radiusNorm,
        prev.center,
        prev.radiusNorm
      );
    }
  }

  return updated;
}

/** Enforce fixed New Zone Meta diameters across any loaded/migrated safe zone list */
export function enforceNewZoneMeta(
  zones: SafeZone[],
  mapId: MapId,
  freePlacement = false
): SafeZone[] {
  const specs = getZoneSpecs(mapId);
  const next: SafeZone[] = [];
  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i];
    const src = zones[i]?.center ?? { u: 0.5, v: 0.5 };
    let center = { ...src };
    if (!freePlacement && !zones[i]?.locked) {
      if (i === 0) {
        center = clampCircle1InMap(center, spec.radiusNorm);
      } else {
        const parent = next[i - 1];
        center = clampCircleInsideParent(center, spec.radiusNorm, parent.center, parent.radiusNorm);
      }
    }
    next.push({
      phase: spec.phase,
      center,
      radiusNorm: spec.radiusNorm,
      locked: zones[i]?.locked ?? false,
    });
  }
  return next;
}

/** Interpolate the active Blue Zone ring as it shrinks from current phase toward next phase */
export function getInterpolatedBlueZone(
  zones: SafeZone[],
  activePhase: number,
  simProgress: number
): { center: NormalizedPoint; radiusNorm: number } {
  const currIdx = Math.min(zones.length - 1, Math.max(0, activePhase - 1));
  const curr = zones[currIdx];
  const next = zones[currIdx + 1];
  if (!next || simProgress <= 0) {
    return { center: curr.center, radiusNorm: curr.radiusNorm };
  }
  const t = Math.min(1, Math.max(0, simProgress));
  return {
    center: {
      u: curr.center.u + (next.center.u - curr.center.u) * t,
      v: curr.center.v + (next.center.v - curr.center.v) * t,
    },
    radiusNorm: curr.radiusNorm + (next.radiusNorm - curr.radiusNorm) * t,
  };
}
