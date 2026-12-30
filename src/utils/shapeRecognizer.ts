import {
  DrawingObject,
  EllipseDrawing,
  LineDrawing,
  NormalizedPoint,
  PolygonDrawing,
  QuickShapeKind,
  StrokeStyle,
} from '../types/studio';
import { clamp01, makeId } from './coords';

export interface CapturePoint {
  u: number;
  v: number;
  /** Screen pixel coords for accurate hold displacement checks */
  x: number;
  y: number;
  t: number;
}

export interface RecognizedShapeResult {
  kind: QuickShapeKind;
  label: string;
  anchor: NormalizedPoint;
  draft: LineDrawing | EllipseDrawing | PolygonDrawing;
}

export interface StyleOptions {
  color: string;
  strokeWidth: number;
  opacity: number;
  strokeStyle: StrokeStyle;
  autoArrowhead: boolean;
}

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function pathLength(pts: { x: number; y: number }[]): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += dist(pts[i - 1], pts[i]);
  }
  return len;
}

/** Perpendicular distance from point P to segment AB */
function perpDistance(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number }
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Ramer-Douglas-Peucker polyline simplification */
export function rdpSimplify<T extends { x: number; y: number }>(pts: T[], epsilon: number): T[] {
  if (pts.length <= 2) return pts.slice();
  let maxDist = 0;
  let index = 0;
  const first = pts[0];
  const last = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) {
    const d = perpDistance(pts[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }
  if (maxDist > epsilon) {
    const left = rdpSimplify(pts.slice(0, index + 1), epsilon);
    const right = rdpSimplify(pts.slice(index), epsilon);
    return left.slice(0, -1).concat(right);
  }
  return [first, last];
}

function getBounds(pts: { x: number; y: number }[]) {
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    minX,
    maxX,
    minY,
    maxY,
    width: Math.max(1e-4, maxX - minX),
    height: Math.max(1e-4, maxY - minY),
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };
}

function getCentroid<T extends { x: number; y: number }>(pts: T[]): { x: number; y: number } {
  let sx = 0,
    sy = 0;
  for (const p of pts) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / pts.length, y: sy / pts.length };
}

/** Detect if a drawn open stroke ends with a sharp back-hook representing an arrowhead */
function detectArrowHook(pts: CapturePoint[]): { isArrow: boolean; tipIndex: number } {
  if (pts.length < 8) return { isArrow: false, tipIndex: pts.length - 1 };
  const totalLen = pathLength(pts);
  if (totalLen < 40) return { isArrow: false, tipIndex: pts.length - 1 };

  // Search the final 30% of the stroke for a sharp direction reversal (> 115 degrees)
  const startSearch = Math.floor(pts.length * 0.65);
  for (let i = startSearch; i < pts.length - 2; i++) {
    const prev = pts[Math.max(0, i - 4)];
    const tip = pts[i];
    const next = pts[pts.length - 1];
    const v1x = tip.x - prev.x;
    const v1y = tip.y - prev.y;
    const v2x = next.x - tip.x;
    const v2y = next.y - tip.y;
    const m1 = Math.hypot(v1x, v1y);
    const m2 = Math.hypot(v2x, v2y);
    if (m1 < 12 || m2 < 8 || m2 > totalLen * 0.4) continue;
    const cosAngle = (v1x * v2x + v1y * v2y) / (m1 * m2);
    if (cosAngle < -0.35) {
      // Check that main shaft up to tip is reasonably straight
      const shaft = pts.slice(0, i + 1);
      const shaftLen = pathLength(shaft);
      const shaftChord = dist(shaft[0], tip);
      if (shaftChord > 25 && shaftLen / shaftChord < 1.22) {
        return { isArrow: true, tipIndex: i };
      }
    }
  }
  return { isArrow: false, tipIndex: pts.length - 1 };
}

/** Linear regression to map screen coordinates back into normalized (u, v) cleanly */
function buildScreenToUVMapper(pts: CapturePoint[]) {
  const b = getBounds(pts);
  let minU = Infinity,
    maxU = -Infinity,
    minV = Infinity,
    maxV = -Infinity;
  for (const p of pts) {
    if (p.u < minU) minU = p.u;
    if (p.u > maxU) maxU = p.u;
    if (p.v < minV) minV = p.v;
    if (p.v > maxV) maxV = p.v;
  }
  const scaleX = b.width > 1 ? (maxU - minU) / b.width : 1 / 1024;
  const scaleY = b.height > 1 ? (maxV - minV) / b.height : 1 / 1024;
  // Use average positive scale when one axis collapsed (e.g. horizontal line)
  const fallbackScale = Math.max(scaleX, scaleY, 1e-6);
  const sx = b.width > 6 ? scaleX : fallbackScale;
  const sy = b.height > 6 ? scaleY : fallbackScale;
  const ref = pts[0];
  return (x: number, y: number): NormalizedPoint => ({
    u: clamp01(ref.u + (x - ref.x) * sx),
    v: clamp01(ref.v + (y - ref.y) * sy),
  });
}

function getNormBounds(pts: NormalizedPoint[]) {
  let minU = Infinity,
    maxU = -Infinity,
    minV = Infinity,
    maxV = -Infinity;
  for (const p of pts) {
    if (p.u < minU) minU = p.u;
    if (p.u > maxU) maxU = p.u;
    if (p.v < minV) minV = p.v;
    if (p.v > maxV) maxV = p.v;
  }
  return {
    minU,
    maxU,
    minV,
    maxV,
    w: maxU - minU,
    h: maxV - minV,
    cu: (minU + maxU) / 2,
    cv: (minV + maxV) / 2,
  };
}

/** Orthogonalize a 4-vertex polygon into an axis-aligned rectangle (or square if close to 1:1) */
function makeNiceRectangle(verts: NormalizedPoint[]): {
  vertices: NormalizedPoint[];
  isSquare: boolean;
  center: NormalizedPoint;
} {
  const nb = getNormBounds(verts);
  const ratio = Math.min(nb.w, nb.h) / Math.max(nb.w, nb.h, 1e-6);
  const isSquare = ratio > 0.8;
  const hw = isSquare ? (nb.w + nb.h) / 4 : nb.w / 2;
  const hh = isSquare ? (nb.w + nb.h) / 4 : nb.h / 2;
  return {
    isSquare,
    center: { u: nb.cu, v: nb.cv },
    vertices: [
      { u: clamp01(nb.cu - hw), v: clamp01(nb.cv - hh) },
      { u: clamp01(nb.cu + hw), v: clamp01(nb.cv - hh) },
      { u: clamp01(nb.cu + hw), v: clamp01(nb.cv + hh) },
      { u: clamp01(nb.cu - hw), v: clamp01(nb.cv + hh) },
    ],
  };
}

/**
 * Main QuickShape geometric classifier.
 * Runs after a stationary hold (<=6px radius for 450ms) when stroke length > 25px.
 */
export function recognizeQuickShape(
  rawPoints: CapturePoint[],
  style: StyleOptions
): RecognizedShapeResult | null {
  if (rawPoints.length < 3) return null;
  const totalLen = pathLength(rawPoints);
  if (totalLen < 25) return null;

  const baseProps = {
    id: makeId('qs'),
    color: style.color,
    strokeWidth: style.strokeWidth,
    opacity: style.opacity,
    strokeStyle: style.strokeStyle,
  };

  // 1. Check Arrow hook first (so a line with a hand-drawn arrow head isn't misread as a polygon)
  const hook = detectArrowHook(rawPoints);
  if (hook.isArrow) {
    const start = { u: rawPoints[0].u, v: rawPoints[0].v };
    const end = { u: rawPoints[hook.tipIndex].u, v: rawPoints[hook.tipIndex].v };
    const draft: LineDrawing = {
      ...baseProps,
      kind: 'arrow',
      start,
      end,
    };
    return {
      kind: 'arrow',
      label: 'Snapped: Arrow',
      anchor: { ...start },
      draft,
    };
  }

  const startPt = rawPoints[0];
  const endPt = rawPoints[rawPoints.length - 1];
  const chordLen = dist(startPt, endPt);
  const bounds = getBounds(rawPoints);
  const diag = Math.hypot(bounds.width, bounds.height);
  const closureRatio = chordLen / Math.max(diag, 1);

  // 2. Check Straight Line (open stroke with low perpendicular deviation)
  let maxPerp = 0;
  for (const p of rawPoints) {
    const d = perpDistance(p, startPt, endPt);
    if (d > maxPerp) maxPerp = d;
  }
  const straightnessRatio = totalLen / Math.max(chordLen, 1e-4);
  if (closureRatio > 0.35 && (straightnessRatio < 1.14 || maxPerp / Math.max(chordLen, 1) < 0.09)) {
    const start = { u: startPt.u, v: startPt.v };
    const end = { u: endPt.u, v: endPt.v };
    const kind = style.autoArrowhead ? 'arrow' : 'line';
    const draft: LineDrawing = {
      ...baseProps,
      kind,
      start,
      end,
    };
    return {
      kind,
      label: kind === 'arrow' ? 'Snapped: Arrow' : 'Snapped: Line',
      anchor: { ...start },
      draft,
    };
  }

  // 3. Closed shapes analysis (Circle, Ellipse, Triangle, Rectangle, Polygon)
  const isClosed = chordLen < Math.max(38, diag * 0.32) || closureRatio < 0.32;
  if (isClosed && diag > 18) {
    const closedPts = [...rawPoints, { ...startPt }];
    const centroid = getCentroid(rawPoints);
    const toUV = buildScreenToUVMapper(rawPoints);

    // Measure radial variance around centroid
    const radii = rawPoints.map((p) => Math.hypot(p.x - centroid.x, p.y - centroid.y));
    const meanR = radii.reduce((a, b) => a + b, 0) / radii.length;
    const stdR = Math.sqrt(
      radii.reduce((acc, r) => acc + (r - meanR) * (r - meanR), 0) / radii.length
    );
    const cvRadius = stdR / Math.max(meanR, 1);

    // Measure elliptical normalized residual against bounding box axes
    const rxPx = bounds.width / 2;
    const ryPx = bounds.height / 2;
    const ellResidual =
      rawPoints.reduce((acc, p) => {
        const nx = (p.x - bounds.cx) / Math.max(rxPx, 1);
        const ny = (p.y - bounds.cy) / Math.max(ryPx, 1);
        return acc + Math.abs(Math.hypot(nx, ny) - 1);
      }, 0) / rawPoints.length;

    const aspect = Math.min(bounds.width, bounds.height) / Math.max(bounds.width, bounds.height, 1);

    // Simplify closed curve via RDP to count corners
    const epsilon = Math.max(10, diag * 0.085);
    let simplified = rdpSimplify(closedPts, epsilon);
    // Drop closing duplicate vertex
    if (
      simplified.length > 1 &&
      dist(simplified[0], simplified[simplified.length - 1]) < epsilon * 1.15
    ) {
      simplified = simplified.slice(0, -1);
    }

    // Refine corner count: remove near-collinear midpoints
    const corners: CapturePoint[] = [];
    if (simplified.length >= 3) {
      for (let i = 0; i < simplified.length; i++) {
        const prev = simplified[(i - 1 + simplified.length) % simplified.length];
        const curr = simplified[i];
        const next = simplified[(i + 1) % simplified.length];
        const v1x = curr.x - prev.x;
        const v1y = curr.y - prev.y;
        const v2x = next.x - curr.x;
        const v2y = next.y - curr.y;
        const m1 = Math.hypot(v1x, v1y);
        const m2 = Math.hypot(v2x, v2y);
        if (m1 < 6 || m2 < 6) continue;
        const cosA = (v1x * v2x + v1y * v2y) / (m1 * m2);
        // Keep vertex if turn angle is sharper than ~28 degrees
        if (cosA < 0.88) corners.push(curr);
      }
    }

    const normBounds = getNormBounds(rawPoints);
    const centerUV = { u: normBounds.cu, v: normBounds.cv };

    // Strong Circle / Ellipse check first when smooth
    if (cvRadius < 0.16 && aspect > 0.78) {
      const rNorm = (normBounds.w + normBounds.h) / 4;
      const draft: EllipseDrawing = {
        ...baseProps,
        kind: 'circle',
        center: centerUV,
        rx: rNorm,
        ry: rNorm,
        rotation: 0,
        fillOpacity: 0.08,
      };
      return {
        kind: 'circle',
        label: 'Snapped: Circle',
        anchor: { ...centerUV },
        draft,
      };
    }

    if (ellResidual < 0.145 && corners.length >= 5) {
      const draft: EllipseDrawing = {
        ...baseProps,
        kind: 'ellipse',
        center: centerUV,
        rx: normBounds.w / 2,
        ry: normBounds.h / 2,
        rotation: 0,
        fillOpacity: 0.08,
      };
      return {
        kind: 'ellipse',
        label: 'Snapped: Ellipse',
        anchor: { ...centerUV },
        draft,
      };
    }

    // Polygon checks by corner count
    if (corners.length === 3) {
      const verts = corners.map((c) => toUV(c.x, c.y));
      const draft: PolygonDrawing = {
        ...baseProps,
        kind: 'triangle',
        center: {
          u: (verts[0].u + verts[1].u + verts[2].u) / 3,
          v: (verts[0].v + verts[1].v + verts[2].v) / 3,
        },
        vertices: verts,
        rotation: 0,
        fillOpacity: 0.08,
      };
      return {
        kind: 'triangle',
        label: 'Snapped: Triangle',
        anchor: { ...draft.center },
        draft,
      };
    }

    if (corners.length === 4) {
      const rawVerts = corners.map((c) => toUV(c.x, c.y));
      // Check how axis-aligned the drawn quad is; if close, snap clean 90-degree corners!
      const rect = makeNiceRectangle(rawVerts);
      const draft: PolygonDrawing = {
        ...baseProps,
        kind: 'rectangle',
        center: rect.center,
        vertices: rect.vertices,
        rotation: 0,
        fillOpacity: 0.08,
      };
      return {
        kind: 'rectangle',
        label: rect.isSquare ? 'Snapped: Square' : 'Snapped: Rectangle',
        anchor: { ...rect.center },
        draft,
      };
    }

    // Fallback elliptical / circular snap for rough closed loops
    if (ellResidual < 0.22) {
      const isCircle = aspect > 0.8;
      const rNorm = (normBounds.w + normBounds.h) / 4;
      const draft: EllipseDrawing = {
        ...baseProps,
        kind: isCircle ? 'circle' : 'ellipse',
        center: centerUV,
        rx: isCircle ? rNorm : normBounds.w / 2,
        ry: isCircle ? rNorm : normBounds.h / 2,
        rotation: 0,
        fillOpacity: 0.08,
      };
      return {
        kind: isCircle ? 'circle' : 'ellipse',
        label: isCircle ? 'Snapped: Circle' : 'Snapped: Ellipse',
        anchor: { ...centerUV },
        draft,
      };
    }

    if (corners.length >= 5 && corners.length <= 8) {
      const verts = corners.map((c) => toUV(c.x, c.y));
      const draft: PolygonDrawing = {
        ...baseProps,
        kind: 'polygon',
        center: centerUV,
        vertices: verts,
        rotation: 0,
        fillOpacity: 0.08,
      };
      return {
        kind: 'polygon',
        label: `Snapped: ${corners.length}-gon`,
        anchor: { ...centerUV },
        draft,
      };
    }
  }

  // Fallback: if stroke was moderately straight, snap to a clean line anyway
  if (straightnessRatio < 1.32 && chordLen > 24) {
    const start = { u: startPt.u, v: startPt.v };
    const end = { u: endPt.u, v: endPt.v };
    const kind = style.autoArrowhead ? 'arrow' : 'line';
    return {
      kind,
      label: kind === 'arrow' ? 'Snapped: Arrow' : 'Snapped: Line',
      anchor: { ...start },
      draft: {
        ...baseProps,
        kind,
        start,
        end,
      },
    };
  }

  return null;
}

/**
 * Live transform of a snapped QuickShape while the user continues holding & dragging.
 * - Lines / Arrows: moves endpoint directly to cursor.
 * - Circles / Ellipses / Polygons: resizes proportionally & rotates around anchor center!
 */
export function updateQuickShapeLive(
  initial: RecognizedShapeResult,
  initialPointerUV: NormalizedPoint,
  currentPointerUV: NormalizedPoint
): LineDrawing | EllipseDrawing | PolygonDrawing {
  const { draft, anchor } = initial;

  if (draft.kind === 'line' || draft.kind === 'arrow') {
    return {
      ...draft,
      end: clamp01Point(currentPointerUV),
    };
  }

  const initVecU = initialPointerUV.u - anchor.u;
  const initVecV = initialPointerUV.v - anchor.v;
  const initDist = Math.max(1e-4, Math.hypot(initVecU, initVecV));
  const initAngle = Math.atan2(initVecV, initVecU);

  const curVecU = currentPointerUV.u - anchor.u;
  const curVecV = currentPointerUV.v - anchor.v;
  const curDist = Math.max(0.004, Math.hypot(curVecU, curVecV));
  const curAngle = Math.atan2(curVecV, curVecU);

  const scale = curDist / initDist;
  const deltaAngle = curAngle - initAngle;

  if (draft.kind === 'circle' || draft.kind === 'ellipse') {
    return {
      ...draft,
      rx: Math.min(0.49, Math.max(0.004, draft.rx * scale)),
      ry: Math.min(0.49, Math.max(0.004, draft.ry * scale)),
      rotation: draft.kind === 'circle' ? 0 : draft.rotation + deltaAngle,
    };
  }

  // Polygon / triangle / rectangle: scale & rotate vertices around anchor
  const poly = draft as PolygonDrawing;
  const cosA = Math.cos(deltaAngle);
  const sinA = Math.sin(deltaAngle);
  const newVerts = poly.vertices.map((v) => {
    const du = (v.u - anchor.u) * scale;
    const dv = (v.v - anchor.v) * scale;
    return {
      u: clamp01(anchor.u + du * cosA - dv * sinA),
      v: clamp01(anchor.v + du * sinA + dv * cosA),
    };
  });

  return {
    ...poly,
    vertices: newVerts,
    rotation: poly.rotation + deltaAngle,
  };
}

function clamp01Point(p: NormalizedPoint): NormalizedPoint {
  return { u: clamp01(p.u), v: clamp01(p.v) };
}

/** Sample any DrawingObject into one or more normalized polylines for 3D terrain draping */
export function drawingToPolylines(obj: DrawingObject): NormalizedPoint[][] {
  if (obj.kind === 'freehand') {
    return obj.points.length >= 2 ? [obj.points] : [];
  }
  if (obj.kind === 'line' || obj.kind === 'arrow') {
    const segs: NormalizedPoint[][] = [[obj.start, obj.end]];
    if (obj.kind === 'arrow') {
      const du = obj.end.u - obj.start.u;
      const dv = obj.end.v - obj.start.v;
      const len = Math.hypot(du, dv);
      if (len > 1e-4) {
        const headLen = Math.min(0.028, len * 0.28);
        const angle = Math.atan2(dv, du);
        const a1 = angle + Math.PI * 0.82;
        const a2 = angle - Math.PI * 0.82;
        segs.push([
          { u: obj.end.u + Math.cos(a1) * headLen, v: obj.end.v + Math.sin(a1) * headLen },
          obj.end,
          { u: obj.end.u + Math.cos(a2) * headLen, v: obj.end.v + Math.sin(a2) * headLen },
        ]);
      }
    }
    return segs;
  }
  if (obj.kind === 'circle' || obj.kind === 'ellipse') {
    const pts: NormalizedPoint[] = [];
    const steps = 64;
    const cosR = Math.cos(obj.rotation);
    const sinR = Math.sin(obj.rotation);
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const lx = Math.cos(t) * obj.rx;
      const ly = Math.sin(t) * obj.ry;
      pts.push({
        u: clamp01(obj.center.u + lx * cosR - ly * sinR),
        v: clamp01(obj.center.v + lx * sinR + ly * cosR),
      });
    }
    return [pts];
  }
  if (obj.kind === 'triangle' || obj.kind === 'rectangle' || obj.kind === 'polygon') {
    if (obj.vertices.length < 2) return [];
    return [[...obj.vertices, obj.vertices[0]]];
  }
  return [];
}
