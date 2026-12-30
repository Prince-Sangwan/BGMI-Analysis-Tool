import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import Konva from 'konva';
import {
  Arrow,
  Circle,
  Ellipse,
  Group,
  Image as KonvaImage,
  Layer,
  Line,
  Path,
  Rect,
  Shape,
  Stage,
  Text,
  Transformer,
} from 'react-konva';
import { MAP_REGISTRY } from '../data/mapRegistry';
import { VEHICLE_SPAWNS } from '../data/vehicleSpawns';
import { useStudioStore } from '../store/useStudioStore';
import {
  DrawingObject,
  FreehandDrawing,
  NormalizedPoint,
  QuickShapePreview,
  StampType,
  StrokeStyle,
} from '../types/studio';
import {
  REF_MAP_PX,
  clamp01,
  getTravelTimes,
  makeId,
  polylineLengthMeters,
} from '../utils/coords';
import { getOrCreateMapAssets } from '../utils/proceduralMaps';
import {
  CapturePoint,
  RecognizedShapeResult,
  recognizeQuickShape,
  updateQuickShapeLive,
} from '../utils/shapeRecognizer';
import { getInterpolatedBlueZone } from '../utils/zoneSimulator';

export interface Canvas2DHandle {
  exportPng: () => string | null;
}

const STAMP_META: Record<StampType, { glyph: string; bg: string; fg: string; label: string }> = {
  vehicle: { glyph: 'V', bg: '#F59E0B', fg: '#0B0E14', label: 'VEH' },
  highground: { glyph: '▲', bg: '#84CC16', fg: '#0B0E14', label: 'HG' },
  danger: { glyph: '!', bg: '#EF4444', fg: '#FFFFFF', label: 'DANGER' },
  smoke: { glyph: '≈', bg: '#94A3B8', fg: '#0B0E14', label: 'SMOKE' },
  nade: { glyph: '✦', bg: '#FB923C', fg: '#0B0E14', label: 'UTIL' },
  compound: { glyph: '◆', bg: '#38BDF8', fg: '#0B0E14', label: 'PIN' },
};

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(0, 229, 255, ${alpha})`;
  const n = parseInt(clean, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getDashArray(style: StrokeStyle, width: number): number[] | undefined {
  if (style === 'dashed') return [Math.max(8, width * 2.8), Math.max(6, width * 1.8)];
  if (style === 'dotted') return [1, Math.max(5, width * 1.9)];
  return undefined;
}

function flatPts(points: NormalizedPoint[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < points.length; i++) {
    out.push(points[i].u * REF_MAP_PX, points[i].v * REF_MAP_PX);
  }
  return out;
}

/** Distance from point P to segment AB in normalized UV */
function distPointToSegUV(p: NormalizedPoint, a: NormalizedPoint, b: NormalizedPoint): number {
  const dx = b.u - a.u;
  const dy = b.v - a.v;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-10) return Math.hypot(p.u - a.u, p.v - a.v);
  const t = Math.max(0, Math.min(1, ((p.u - a.u) * dx + (p.v - a.v) * dy) / lenSq));
  return Math.hypot(p.u - (a.u + t * dx), p.v - (a.v + t * dy));
}

function isDrawingHit(d: DrawingObject, uv: NormalizedPoint, tolUV: number): boolean {
  if (d.kind === 'freehand') {
    for (let i = 1; i < d.points.length; i++) {
      if (distPointToSegUV(uv, d.points[i - 1], d.points[i]) <= tolUV) return true;
    }
    return false;
  }
  if (d.kind === 'line' || d.kind === 'arrow') {
    return distPointToSegUV(uv, d.start, d.end) <= tolUV;
  }
  if (d.kind === 'circle' || d.kind === 'ellipse') {
    const du = uv.u - d.center.u;
    const dv = uv.v - d.center.v;
    const cos = Math.cos(-d.rotation);
    const sin = Math.sin(-d.rotation);
    const lx = du * cos - dv * sin;
    const ly = du * sin + dv * cos;
    const norm = Math.hypot(lx / Math.max(d.rx, 0.005), ly / Math.max(d.ry, 0.005));
    return Math.abs(norm - 1) < 0.25 || norm < 0.18;
  }
  if (d.kind === 'triangle' || d.kind === 'rectangle' || d.kind === 'polygon') {
    const v = d.vertices;
    for (let i = 0; i < v.length; i++) {
      if (distPointToSegUV(uv, v[i], v[(i + 1) % v.length]) <= tolUV) return true;
    }
    return false;
  }
  if (d.kind === 'text') {
    return Math.hypot(uv.u - d.position.u, uv.v - d.position.v) <= Math.max(tolUV * 2, 0.025);
  }
  return false;
}

/** Split a freehand stroke by removing points inside eraser circle */
function splitFreehandByEraser(
  d: FreehandDrawing,
  uv: NormalizedPoint,
  radiusUV: number
): FreehandDrawing[] {
  let hit = false;
  const segments: NormalizedPoint[][] = [];
  let current: NormalizedPoint[] = [];

  for (const pt of d.points) {
    if (Math.hypot(pt.u - uv.u, pt.v - uv.v) <= radiusUV) {
      hit = true;
      if (current.length >= 2) segments.push(current);
      current = [];
    } else {
      current.push(pt);
    }
  }
  if (current.length >= 2) segments.push(current);
  if (!hit) return [d];
  return segments.map((pts, i) => ({
    ...d,
    id: i === 0 ? d.id : makeId('fh'),
    points: pts,
  }));
}

export const Canvas2D = React.forwardRef<Canvas2DHandle>(function Canvas2D(_, ref) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const transformerRef = useRef<Konva.Transformer>(null);

  const mapId = useStudioStore((s) => s.mapId);
  const mapVersion = useStudioStore((s) => s.mapAssetVersion[s.mapId]);
  const tool = useStudioStore((s) => s.tool);
  const eraserMode = useStudioStore((s) => s.eraserMode);
  const color = useStudioStore((s) => s.color);
  const strokeWidth = useStudioStore((s) => s.strokeWidth);
  const opacity = useStudioStore((s) => s.opacity);
  const strokeStyle = useStudioStore((s) => s.strokeStyle);
  const quickShapeEnabled = useStudioStore((s) => s.quickShapeEnabled);
  const autoArrowhead = useStudioStore((s) => s.autoArrowhead);
  const showCorridors = useStudioStore((s) => s.showCorridors);
  const activeStampType = useStudioStore((s) => s.activeStampType);
  const selectedTeamSlot = useStudioStore((s) => s.selectedTeamSlot);
  const selectedObjectId = useStudioStore((s) => s.selectedObjectId);
  const selectedObjectKind = useStudioStore((s) => s.selectedObjectKind);

  const safeZones = useStudioStore((s) => s.safeZones);
  const activePhase = useStudioStore((s) => s.activePhase);
  const zoneDeployPhase = useStudioStore((s) => s.zoneDeployPhase);
  const simProgress = useStudioStore((s) => s.simProgress);
  const zoneDisplay = useStudioStore((s) => s.zoneDisplay);
  const drawings = useStudioStore((s) => s.drawings);
  const planePath = useStudioStore((s) => s.planePath);
  const teamConfigs = useStudioStore((s) => s.teamConfigs);
  const teamMarkers = useStudioStore((s) => s.teamMarkers);
  const stamps = useStudioStore((s) => s.stamps);
  const rulers = useStudioStore((s) => s.rulers);
  const layers = useStudioStore((s) => s.layers);

  const setCursorUV = useStudioStore((s) => s.setCursorUV);
  const setZoom2D = useStudioStore((s) => s.setZoom2D);
  const setSelection = useStudioStore((s) => s.setSelection);
  const moveZone = useStudioStore((s) => s.moveZone);
  const setZoneManual = useStudioStore((s) => s.setZoneManual);
  const addDrawing = useStudioStore((s) => s.addDrawing);
  const updateDrawing = useStudioStore((s) => s.updateDrawing);
  const removeDrawing = useStudioStore((s) => s.removeDrawing);
  const replaceDrawings = useStudioStore((s) => s.replaceDrawings);
  const setPlanePath = useStudioStore((s) => s.setPlanePath);
  const addTeamMarker = useStudioStore((s) => s.addTeamMarker);
  const moveTeamMarker = useStudioStore((s) => s.moveTeamMarker);
  const removeTeamMarker = useStudioStore((s) => s.removeTeamMarker);
  const addStamp = useStudioStore((s) => s.addStamp);
  const moveStamp = useStudioStore((s) => s.moveStamp);
  const removeStamp = useStudioStore((s) => s.removeStamp);
  const addRuler = useStudioStore((s) => s.addRuler);
  const showToast = useStudioStore((s) => s.showToast);

  const [size, setSize] = useState({ width: 1000, height: 700 });
  const [view, setView] = useState({ x: 0, y: 0, scale: 0.65 });

  // Active gesture drafts
  const [activeStroke, setActiveStroke] = useState<CapturePoint[] | null>(null);
  const [quickPreview, setQuickPreview] = useState<QuickShapePreview | null>(null);
  const [arrowDraft, setArrowDraft] = useState<{ start: NormalizedPoint; end: NormalizedPoint } | null>(null);
  const [planeDraft, setPlaneDraft] = useState<{ start: NormalizedPoint; end: NormalizedPoint } | null>(null);
  const [rulerDraft, setRulerDraft] = useState<NormalizedPoint[]>([]);
  const [rulerCursor, setRulerCursor] = useState<NormalizedPoint | null>(null);

  // Refs for low-latency QuickShape stationary hold detection (450ms, <= 6px radius)
  const isDrawingRef = useRef(false);
  const strokePtsRef = useRef<CapturePoint[]>([]);
  const holdTimerRef = useRef<number | null>(null);
  const holdAnchorScreenRef = useRef<{ x: number; y: number } | null>(null);
  const snappedResultRef = useRef<RecognizedShapeResult | null>(null);
  const snappedPointerUVRef = useRef<NormalizedPoint | null>(null);
  const quickPreviewRef = useRef<QuickShapePreview | null>(null);
  const isPanningRef = useRef(false);
  const panStartRef = useRef<{ sx: number; sy: number; vx: number; vy: number } | null>(null);
  const isErasingRef = useRef(false);
  const eraserHistoryPushedRef = useRef(false);
  const shapeNodeRefs = useRef<Map<string, Konva.Node>>(new Map());

  // Multi-touch pinch-zoom & two-finger pan state
  const isPinchingRef = useRef(false);
  const pinchStartRef = useRef<{
    dist: number;
    midX: number;
    midY: number;
    scale: number;
    vx: number;
    vy: number;
  } | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;

  const mapDef = MAP_REGISTRY[mapId];

  // Fetch cached official/custom/procedural map assets
  const mapAssets = useMemo(() => {
    void mapVersion;
    return getOrCreateMapAssets(mapId);
  }, [mapId, mapVersion]);

  // Native 8K deep-zoom 4x4 tile cache (2048x2048 WebP tiles loaded lazily on zoom >= 1.55x)
  const tileCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const tileLoadingRef = useRef<Set<string>>(new Set());
  const [tileTick, setTileTick] = useState(0);

  const visibleHighResTiles = useMemo(() => {
    if (!mapAssets.isOfficialDiffuse || mapAssets.isCustomDiffuse || view.scale < 1.55) {
      return [];
    }
    const minU = Math.max(0, -view.x / (view.scale * REF_MAP_PX));
    const maxU = Math.min(1, (size.width - view.x) / (view.scale * REF_MAP_PX));
    const minV = Math.max(0, -view.y / (view.scale * REF_MAP_PX));
    const maxV = Math.min(1, (size.height - view.y) / (view.scale * REF_MAP_PX));
    const c0 = Math.max(0, Math.floor(minU * 4));
    const c1 = Math.min(3, Math.floor(maxU * 4));
    const r0 = Math.max(0, Math.floor(minV * 4));
    const r1 = Math.min(3, Math.floor(maxV * 4));

    const tiles: Array<{ key: string; r: number; c: number; img: HTMLImageElement }> = [];
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const key = `${mapId}_${r}_${c}`;
        const existing = tileCacheRef.current.get(key);
        if (existing) {
          tiles.push({ key, r, c, img: existing });
        } else if (!tileLoadingRef.current.has(key)) {
          tileLoadingRef.current.add(key);
          const img = new Image();
          img.onload = () => {
            tileCacheRef.current.set(key, img);
            tileLoadingRef.current.delete(key);
            setTileTick((t) => t + 1);
          };
          img.onerror = () => {
            tileLoadingRef.current.delete(key);
          };
          img.src = `/maps/${mapId}-tiles/t_${r}_${c}.webp`;
        }
      }
    }
    void tileTick;
    return tiles;
  }, [mapAssets.isOfficialDiffuse, mapAssets.isCustomDiffuse, mapId, view.scale, view.x, view.y, size.width, size.height, tileTick]);

  // Fit map cleanly inside container on initial mount & resize (tight margins on mobile!)
  const fitToContainer = useCallback((w: number, h: number) => {
    const isNarrow = w < 768;
    const padX = isNarrow ? 8 : 52;
    const padY = isNarrow ? 64 : 112;
    const availW = Math.max(180, w - padX * 2);
    const availH = Math.max(180, h - padY);
    const fitScale = Math.min(availW / REF_MAP_PX, availH / REF_MAP_PX);
    setView({
      x: (w - REF_MAP_PX * fitScale) / 2,
      y: (h - REF_MAP_PX * fitScale) / 2,
      scale: fitScale,
    });
    setZoom2D(fitScale);
  }, [setZoom2D]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0].contentRect;
      if (rect.width > 0 && rect.height > 0) {
        setSize((prev) => {
          const isFirst = prev.width === 1000 && prev.height === 700;
          if (isFirst || Math.abs(prev.width - rect.width) > 40) {
            fitToContainer(rect.width, rect.height);
          }
          return { width: rect.width, height: rect.height };
        });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitToContainer]);

  // Export clean 2x PNG snapshot (hides transformer during capture)
  useImperativeHandle(ref, () => ({
    exportPng: () => {
      const stage = stageRef.current;
      if (!stage) return null;
      const tr = transformerRef.current;
      const prevVis = tr?.visible() ?? false;
      tr?.visible(false);
      stage.batchDraw();
      const url = stage.toDataURL({ pixelRatio: 2, mimeType: 'image/png' });
      tr?.visible(prevVis);
      stage.batchDraw();
      return url;
    },
  }));

  // Attach Konva Transformer to selected drawing node
  useEffect(() => {
    const tr = transformerRef.current;
    if (!tr) return;
    if (selectedObjectId && selectedObjectKind === 'drawing' && tool === 'select') {
      const node = shapeNodeRefs.current.get(selectedObjectId);
      if (node) {
        tr.nodes([node]);
        tr.getLayer()?.batchDraw();
        return;
      }
    }
    tr.nodes([]);
    tr.getLayer()?.batchDraw();
  }, [selectedObjectId, selectedObjectKind, tool, drawings]);

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const stageToUV = (sx: number, sy: number): NormalizedPoint => ({
    u: (sx - view.x) / (view.scale * REF_MAP_PX),
    v: (sy - view.y) / (view.scale * REF_MAP_PX),
  });

  const uvToStage = (p: NormalizedPoint): { x: number; y: number } => ({
    x: view.x + p.u * REF_MAP_PX * view.scale,
    y: view.y + p.v * REF_MAP_PX * view.scale,
  });

  // Trigger QuickShape recognition check after 450ms stationary hold
  const triggerQuickShape = useCallback(() => {
    if (!isDrawingRef.current || snappedResultRef.current) return;
    const pts = strokePtsRef.current;
    if (pts.length < 3) return;
    const res = recognizeQuickShape(pts, {
      color,
      strokeWidth,
      opacity,
      strokeStyle,
      autoArrowhead,
    });
    if (!res) return;
    snappedResultRef.current = res;
    const last = pts[pts.length - 1];
    snappedPointerUVRef.current = { u: last.u, v: last.v };
    const nextPreview: QuickShapePreview = {
      kind: res.kind,
      label: res.label,
      anchor: res.anchor,
      draft: res.draft,
      snappedAt: Date.now(),
    };
    quickPreviewRef.current = nextPreview;
    setQuickPreview(nextPreview);
    setActiveStroke(null);
  }, [color, strokeWidth, opacity, strokeStyle, autoArrowhead]);

  const scheduleHoldTimer = useCallback(
    (sx: number, sy: number) => {
      clearHoldTimer();
      holdAnchorScreenRef.current = { x: sx, y: sy };
      if (!quickShapeEnabled) return;
      holdTimerRef.current = window.setTimeout(() => {
        triggerQuickShape();
      }, 450);
    },
    [quickShapeEnabled, triggerQuickShape]
  );

  // Clean up timer on unmount
  useEffect(() => () => clearHoldTimer(), []);

  // Erase hit helper
  const performEraseAt = useCallback(
    (uv: NormalizedPoint) => {
      const tolUV = 14 / (view.scale * REF_MAP_PX);
      if (eraserMode === 'object') {
        // Check drawings top-down
        for (let i = drawings.length - 1; i >= 0; i--) {
          if (isDrawingHit(drawings[i], uv, tolUV)) {
            removeDrawing(drawings[i].id);
            return;
          }
        }
        for (let i = stamps.length - 1; i >= 0; i--) {
          if (Math.hypot(stamps[i].position.u - uv.u, stamps[i].position.v - uv.v) <= tolUV * 1.4) {
            removeStamp(stamps[i].id);
            return;
          }
        }
        for (let i = teamMarkers.length - 1; i >= 0; i--) {
          if (
            Math.hypot(teamMarkers[i].position.u - uv.u, teamMarkers[i].position.v - uv.v) <=
            tolUV * 1.6
          ) {
            removeTeamMarker(teamMarkers[i].id);
            return;
          }
        }
      } else {
        // Stroke segment eraser splits freehand curves cleanly
        let changed = false;
        const nextList: DrawingObject[] = [];
        for (const d of drawings) {
          if (d.kind === 'freehand') {
            const split = splitFreehandByEraser(d, uv, tolUV);
            if (split.length !== 1 || split[0] !== d) {
              changed = true;
              nextList.push(...split);
            } else {
              nextList.push(d);
            }
          } else {
            nextList.push(d);
          }
        }
        if (changed) {
          replaceDrawings(nextList, !eraserHistoryPushedRef.current);
          eraserHistoryPushedRef.current = true;
        }
      }
    },
    [
      drawings,
      eraserMode,
      removeDrawing,
      removeStamp,
      removeTeamMarker,
      replaceDrawings,
      stamps,
      teamMarkers,
      view.scale,
    ]
  );

  // Wheel cursor-centered zoom
  const handleWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    const stage = stageRef.current;
    if (!stage) return;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    const scaleBy = 1.12;
    const oldScale = view.scale;
    const newScale = Math.min(
      12,
      Math.max(0.32, e.evt.deltaY < 0 ? oldScale * scaleBy : oldScale / scaleBy)
    );
    const mapPointX = (pointer.x - view.x) / oldScale;
    const mapPointY = (pointer.y - view.y) / oldScale;
    setView({
      x: pointer.x - mapPointX * newScale,
      y: pointer.y - mapPointY * newScale,
      scale: newScale,
    });
    setZoom2D(newScale);
  };

  // Native two-finger Pinch-to-Zoom & Two-Finger Pan for phones and tablets
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const getTouchMetrics = (t1: Touch, t2: Touch, rect: DOMRect) => ({
      dist: Math.max(10, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY)),
      midX: (t1.clientX + t2.clientX) / 2 - rect.left,
      midY: (t1.clientY + t2.clientY) / 2 - rect.top,
    });

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        e.preventDefault();
        // Cancel any accidental 1-finger ink stroke before pinch started
        isDrawingRef.current = false;
        isPanningRef.current = false;
        isErasingRef.current = false;
        clearHoldTimer();
        setActiveStroke(null);
        strokePtsRef.current = [];
        snappedResultRef.current = null;
        quickPreviewRef.current = null;
        setQuickPreview(null);
        setArrowDraft(null);
        setPlaneDraft(null);

        isPinchingRef.current = true;
        const rect = el.getBoundingClientRect();
        const m = getTouchMetrics(e.touches[0], e.touches[1], rect);
        pinchStartRef.current = {
          dist: m.dist,
          midX: m.midX,
          midY: m.midY,
          scale: viewRef.current.scale,
          vx: viewRef.current.x,
          vy: viewRef.current.y,
        };
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!isPinchingRef.current || !pinchStartRef.current || e.touches.length < 2) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const m = getTouchMetrics(e.touches[0], e.touches[1], rect);
      const start = pinchStartRef.current;
      const newScale = Math.min(12, Math.max(0.32, start.scale * (m.dist / start.dist)));
      const mapPointX = (start.midX - start.vx) / start.scale;
      const mapPointY = (start.midY - start.vy) / start.scale;
      setView({
        x: m.midX - mapPointX * newScale,
        y: m.midY - mapPointY * newScale,
        scale: newScale,
      });
      setZoom2D(newScale);
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        isPinchingRef.current = false;
        pinchStartRef.current = null;
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [setZoom2D]);

  const handlePointerDown = (e: Konva.KonvaEventObject<PointerEvent | MouseEvent>) => {
    if (isPinchingRef.current) return;
    if ('touches' in e.evt && (e.evt as unknown as TouchEvent).touches?.length >= 2) return;
    const stage = stageRef.current;
    if (!stage) return;
    const pos = stage.getPointerPosition();
    if (!pos) return;
    const evt = e.evt;

    // Middle mouse or Pan tool pans viewport
    if (evt.button === 1 || tool === 'pan') {
      isPanningRef.current = true;
      panStartRef.current = { sx: pos.x, sy: pos.y, vx: view.x, vy: view.y };
      return;
    }

    // Right-click finalizes Ruler path cleanly
    if (evt.button === 2) {
      if (tool === 'ruler' && rulerDraft.length >= 2) {
        addRuler(rulerDraft);
        setRulerDraft([]);
      }
      return;
    }

    const uv = stageToUV(pos.x, pos.y);
    const clampedUV = { u: clamp01(uv.u), v: clamp01(uv.v) };

    // Custom Zone Deployment mode: next click places & fixes the armed circle!
    if (zoneDeployPhase !== null) {
      setZoneManual(zoneDeployPhase, clampedUV, true);
      return;
    }

    // Clicking empty background deselects
    const clickedOnStageBg = e.target === stage || e.target.name() === 'map-bg';

    if (tool === 'select') {
      if (clickedOnStageBg) setSelection(null, null);
      return;
    }

    if (tool === 'eraser') {
      isErasingRef.current = true;
      eraserHistoryPushedRef.current = false;
      performEraseAt(clampedUV);
      return;
    }

    if (tool === 'pen' || tool === 'highlighter') {
      if (layers.drawings.locked) {
        showToast('Drawings layer is locked');
        return;
      }
      isDrawingRef.current = true;
      snappedResultRef.current = null;
      snappedPointerUVRef.current = null;
      setQuickPreview(null);
      const pt: CapturePoint = { u: clampedUV.u, v: clampedUV.v, x: pos.x, y: pos.y, t: Date.now() };
      strokePtsRef.current = [pt];
      setActiveStroke([pt]);
      scheduleHoldTimer(pos.x, pos.y);
      return;
    }

    if (tool === 'arrow') {
      if (layers.drawings.locked) {
        showToast('Drawings layer is locked');
        return;
      }
      setArrowDraft({ start: clampedUV, end: clampedUV });
      return;
    }

    if (tool === 'text') {
      if (layers.drawings.locked) {
        showToast('Drawings layer is locked');
        return;
      }
      const text = window.prompt('Enter tactical callout text:', 'PUSH / HOLD');
      if (text && text.trim()) {
        addDrawing({
          id: makeId('txt'),
          kind: 'text',
          position: clampedUV,
          text: text.trim(),
          fontSize: Math.max(14, strokeWidth * 3.8),
          rotation: 0,
          color,
          strokeWidth,
          opacity,
          strokeStyle: 'solid',
        });
      }
      return;
    }

    if (tool === 'plane') {
      if (layers.plane.locked) {
        showToast('Plane Path layer is locked');
        return;
      }
      setPlaneDraft({ start: clampedUV, end: clampedUV });
      return;
    }

    if (tool === 'ruler') {
      setRulerDraft((prev) => [...prev, clampedUV]);
      return;
    }

    if (tool === 'team') {
      addTeamMarker(selectedTeamSlot, clampedUV);
      return;
    }

    if (tool === 'stamp') {
      addStamp(activeStampType, clampedUV);
      return;
    }
  };

  const handlePointerMove = () => {
    if (isPinchingRef.current) return;
    const stage = stageRef.current;
    if (!stage) return;
    const pos = stage.getPointerPosition();
    if (!pos) return;

    const uv = stageToUV(pos.x, pos.y);
    if (uv.u >= 0 && uv.u <= 1 && uv.v >= 0 && uv.v <= 1) {
      setCursorUV(uv);
    } else {
      setCursorUV(null);
    }
    const clampedUV = { u: clamp01(uv.u), v: clamp01(uv.v) };

    if (isPanningRef.current && panStartRef.current) {
      const dx = pos.x - panStartRef.current.sx;
      const dy = pos.y - panStartRef.current.sy;
      setView((prev) => ({
        ...prev,
        x: panStartRef.current!.vx + dx,
        y: panStartRef.current!.vy + dy,
      }));
      return;
    }

    if (isErasingRef.current) {
      performEraseAt(clampedUV);
      return;
    }

    if (isDrawingRef.current) {
      // If shape already snapped via 450ms hold, dragging live-resizes & rotates!
      if (snappedResultRef.current && snappedPointerUVRef.current) {
        const updatedDraft = updateQuickShapeLive(
          snappedResultRef.current,
          snappedPointerUVRef.current,
          clampedUV
        );
        if (quickPreviewRef.current) {
          const next = { ...quickPreviewRef.current, draft: updatedDraft };
          quickPreviewRef.current = next;
          setQuickPreview(next);
        }
        return;
      }

      const last = strokePtsRef.current[strokePtsRef.current.length - 1];
      const distScreen = last ? Math.hypot(pos.x - last.x, pos.y - last.y) : 99;
      if (distScreen >= 2.2) {
        const pt: CapturePoint = { u: clampedUV.u, v: clampedUV.v, x: pos.x, y: pos.y, t: Date.now() };
        strokePtsRef.current.push(pt);
        setActiveStroke([...strokePtsRef.current]);
      }

      // Stationary hold detection: stay within 6px radius to fire 450ms QuickShape snap
      const anchor = holdAnchorScreenRef.current;
      if (!anchor || Math.hypot(pos.x - anchor.x, pos.y - anchor.y) > 6) {
        scheduleHoldTimer(pos.x, pos.y);
      }
      return;
    }

    if (arrowDraft) {
      setArrowDraft({ ...arrowDraft, end: clampedUV });
      return;
    }

    if (planeDraft) {
      setPlaneDraft({ ...planeDraft, end: clampedUV });
      return;
    }

    if (tool === 'ruler' && rulerDraft.length > 0) {
      setRulerCursor(clampedUV);
    }
  };

  const handlePointerUp = () => {
    isPanningRef.current = false;
    panStartRef.current = null;
    isErasingRef.current = false;
    eraserHistoryPushedRef.current = false;

    if (isDrawingRef.current) {
      isDrawingRef.current = false;
      clearHoldTimer();

      if (quickPreviewRef.current && snappedResultRef.current) {
        addDrawing(quickPreviewRef.current.draft);
        snappedResultRef.current = null;
        snappedPointerUVRef.current = null;
        quickPreviewRef.current = null;
        setQuickPreview(null);
        setActiveStroke(null);
        strokePtsRef.current = [];
        return;
      }

      const pts = strokePtsRef.current;
      if (pts.length >= 2) {
        const isHi = tool === 'highlighter' || strokeStyle === 'highlighter';
        addDrawing({
          id: makeId('fh'),
          kind: 'freehand',
          points: pts.map((p) => ({ u: p.u, v: p.v })),
          color,
          strokeWidth: isHi ? Math.max(10, strokeWidth * 2.6) : strokeWidth,
          opacity: isHi ? Math.min(0.45, opacity * 0.45) : opacity,
          strokeStyle: isHi ? 'highlighter' : strokeStyle,
          isHighlighter: isHi,
        });
      }
      strokePtsRef.current = [];
      setActiveStroke(null);
      return;
    }

    if (arrowDraft) {
      if (Math.hypot(arrowDraft.end.u - arrowDraft.start.u, arrowDraft.end.v - arrowDraft.start.v) > 0.006) {
        addDrawing({
          id: makeId('ar'),
          kind: 'arrow',
          start: arrowDraft.start,
          end: arrowDraft.end,
          color,
          strokeWidth,
          opacity,
          strokeStyle: strokeStyle === 'highlighter' ? 'solid' : strokeStyle,
        });
      }
      setArrowDraft(null);
      return;
    }

    if (planeDraft) {
      if (Math.hypot(planeDraft.end.u - planeDraft.start.u, planeDraft.end.v - planeDraft.start.v) > 0.03) {
        setPlanePath({
          start: planeDraft.start,
          end: planeDraft.end,
          showCorridors,
        });
      }
      setPlaneDraft(null);
    }
  };

  const handleDblClick = () => {
    if (tool === 'ruler' && rulerDraft.length >= 2) {
      addRuler(rulerDraft);
      setRulerDraft([]);
      setRulerCursor(null);
    }
  };

  // Safe zone visibility computation
  const blueZoneState = useMemo(
    () => getInterpolatedBlueZone(safeZones, activePhase, simProgress),
    [safeZones, activePhase, simProgress]
  );

  const visibleZones = useMemo(() => {
    if (!layers.zones.visible) return [];
    if (zoneDisplay.activeAndNextOnly) {
      return safeZones.filter((z) => z.phase === activePhase || z.phase === activePhase + 1);
    }
    return safeZones;
  }, [layers.zones.visible, safeZones, activePhase, zoneDisplay.activeAndNextOnly]);

  const activePlane = planeDraft
    ? { start: planeDraft.start, end: planeDraft.end, showCorridors }
    : planePath;

  const inverseScale = 1 / Math.max(0.35, view.scale);
  const labelScale = Math.min(1.45, Math.max(0.32, 1 / Math.pow(view.scale, 0.72)));

  // Active live ruler telemetry readout
  const rulerSummary = useMemo(() => {
    if (rulerDraft.length === 0 || !rulerCursor) return null;
    const pts = [...rulerDraft, rulerCursor];
    const meters = polylineLengthMeters(pts, mapId);
    return { meters, times: getTravelTimes(meters), pt: rulerCursor };
  }, [rulerDraft, rulerCursor, mapId]);

  const [isDragOver, setIsDragOver] = useState(false);

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.dataTransfer.types.includes('application/x-bgmi-team-slot')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (!isDragOver) setIsDragOver(true);
    }
  };

  const handleDragLeave = () => {
    if (isDragOver) setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    setIsDragOver(false);
    const slotRaw = e.dataTransfer.getData('application/x-bgmi-team-slot');
    if (!slotRaw) return;
    e.preventDefault();
    const slot = parseInt(slotRaw, 10);
    if (!Number.isFinite(slot) || slot < 1 || slot > 16) return;
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const uv = stageToUV(sx, sy);
    addTeamMarker(slot, { u: clamp01(uv.u), v: clamp01(uv.v) });
  };

  const vehicleSpawns = VEHICLE_SPAWNS[mapId] ?? [];

  // Cursor style
  const cursorClass =
    zoneDeployPhase !== null
      ? 'cursor-crosshair'
      : tool === 'pan'
      ? 'cursor-grab active:cursor-grabbing'
      : tool === 'select'
      ? 'cursor-default'
      : tool === 'eraser'
      ? 'cursor-cell'
      : 'cursor-crosshair';

  // Render a single vector DrawingObject (reused for live QuickShape preview too!)
  const renderDrawingNode = (d: DrawingObject, isPreview = false) => {
    const isSel = !isPreview && selectedObjectId === d.id && selectedObjectKind === 'drawing';
    const draggable = !isPreview && tool === 'select' && !layers.drawings.locked;
    const dash = getDashArray(d.strokeStyle, d.strokeWidth);
    const glowProps =
      isPreview || d.strokeStyle === 'highlighter'
        ? {
            shadowColor: isPreview ? '#00E5FF' : d.color,
            shadowBlur: isPreview ? 16 : 10,
            shadowOpacity: isPreview ? 0.9 : 0.45,
          }
        : {};

    const common = {
      key: d.id,
      ref: (node: Konva.Node | null) => {
        if (isPreview) return;
        if (node) shapeNodeRefs.current.set(d.id, node);
        else shapeNodeRefs.current.delete(d.id);
      },
      draggable,
      listening: !isPreview && (tool === 'select' || tool === 'eraser'),
      onClick: () => {
        if (!isPreview && tool === 'select') setSelection(d.id, 'drawing');
      },
      onTap: () => {
        if (!isPreview && tool === 'select') setSelection(d.id, 'drawing');
      },
    };

    if (d.kind === 'freehand') {
      return (
        <Line
          {...common}
          points={flatPts(d.points)}
          stroke={d.color}
          strokeWidth={d.strokeWidth}
          opacity={d.opacity}
          tension={0.45}
          lineCap="round"
          lineJoin="round"
          dash={dash}
          hitStrokeWidth={18}
          {...glowProps}
          onDragEnd={(e) => {
            const dx = e.target.x() / REF_MAP_PX;
            const dy = e.target.y() / REF_MAP_PX;
            e.target.position({ x: 0, y: 0 });
            updateDrawing(
              d.id,
              {
                points: d.points.map((p) => ({ u: clamp01(p.u + dx), v: clamp01(p.v + dy) })),
              },
              true
            );
          }}
        />
      );
    }

    if (d.kind === 'line') {
      return (
        <Line
          {...common}
          points={[
            d.start.u * REF_MAP_PX,
            d.start.v * REF_MAP_PX,
            d.end.u * REF_MAP_PX,
            d.end.v * REF_MAP_PX,
          ]}
          stroke={d.color}
          strokeWidth={d.strokeWidth}
          opacity={d.opacity}
          lineCap="round"
          dash={dash}
          hitStrokeWidth={18}
          {...glowProps}
          onDragEnd={(e) => {
            const dx = e.target.x() / REF_MAP_PX;
            const dy = e.target.y() / REF_MAP_PX;
            e.target.position({ x: 0, y: 0 });
            updateDrawing(
              d.id,
              {
                start: { u: clamp01(d.start.u + dx), v: clamp01(d.start.v + dy) },
                end: { u: clamp01(d.end.u + dx), v: clamp01(d.end.v + dy) },
              },
              true
            );
          }}
        />
      );
    }

    if (d.kind === 'arrow') {
      return (
        <Arrow
          {...common}
          points={[
            d.start.u * REF_MAP_PX,
            d.start.v * REF_MAP_PX,
            d.end.u * REF_MAP_PX,
            d.end.v * REF_MAP_PX,
          ]}
          stroke={d.color}
          fill={d.color}
          strokeWidth={d.strokeWidth}
          pointerLength={Math.max(12, d.strokeWidth * 3.4)}
          pointerWidth={Math.max(10, d.strokeWidth * 2.8)}
          opacity={d.opacity}
          lineCap="round"
          dash={dash}
          hitStrokeWidth={20}
          {...glowProps}
          onDragEnd={(e) => {
            const dx = e.target.x() / REF_MAP_PX;
            const dy = e.target.y() / REF_MAP_PX;
            e.target.position({ x: 0, y: 0 });
            updateDrawing(
              d.id,
              {
                start: { u: clamp01(d.start.u + dx), v: clamp01(d.start.v + dy) },
                end: { u: clamp01(d.end.u + dx), v: clamp01(d.end.v + dy) },
              },
              true
            );
          }}
        />
      );
    }

    if (d.kind === 'circle' || d.kind === 'ellipse') {
      return (
        <Ellipse
          {...common}
          x={d.center.u * REF_MAP_PX}
          y={d.center.v * REF_MAP_PX}
          radiusX={d.rx * REF_MAP_PX}
          radiusY={d.ry * REF_MAP_PX}
          rotation={(d.rotation * 180) / Math.PI}
          stroke={d.color}
          strokeWidth={d.strokeWidth}
          opacity={d.opacity}
          fill={hexToRgba(d.color, d.fillOpacity ?? 0.08)}
          fillEnabled={Boolean(d.fillOpacity && d.fillOpacity > 0)}
          dash={dash}
          hitStrokeWidth={18}
          {...glowProps}
          onDragEnd={(e) => {
            updateDrawing(
              d.id,
              {
                center: {
                  u: clamp01(e.target.x() / REF_MAP_PX),
                  v: clamp01(e.target.y() / REF_MAP_PX),
                },
              },
              true
            );
          }}
          onTransformEnd={(e) => {
            const node = e.target as Konva.Ellipse;
            const sx = node.scaleX();
            const sy = node.scaleY();
            node.scaleX(1);
            node.scaleY(1);
            updateDrawing(
              d.id,
              {
                center: {
                  u: clamp01(node.x() / REF_MAP_PX),
                  v: clamp01(node.y() / REF_MAP_PX),
                },
                rx: Math.max(0.005, d.rx * Math.abs(sx)),
                ry: Math.max(0.005, d.ry * Math.abs(sy)),
                rotation: (node.rotation() * Math.PI) / 180,
              },
              true
            );
          }}
        />
      );
    }

    if (d.kind === 'triangle' || d.kind === 'rectangle' || d.kind === 'polygon') {
      // Relative points around center so Konva Transformer rotates/scales around centroid smoothly!
      const relPoints: number[] = [];
      for (const v of d.vertices) {
        relPoints.push((v.u - d.center.u) * REF_MAP_PX, (v.v - d.center.v) * REF_MAP_PX);
      }
      return (
        <Line
          {...common}
          x={d.center.u * REF_MAP_PX}
          y={d.center.v * REF_MAP_PX}
          points={relPoints}
          closed
          stroke={d.color}
          strokeWidth={d.strokeWidth}
          opacity={d.opacity}
          fill={hexToRgba(d.color, d.fillOpacity ?? 0.08)}
          dash={dash}
          lineJoin="round"
          hitStrokeWidth={18}
          {...glowProps}
          onDragEnd={(e) => {
            const newCu = clamp01(e.target.x() / REF_MAP_PX);
            const newCv = clamp01(e.target.y() / REF_MAP_PX);
            const du = newCu - d.center.u;
            const dv = newCv - d.center.v;
            updateDrawing(
              d.id,
              {
                center: { u: newCu, v: newCv },
                vertices: d.vertices.map((v) => ({ u: clamp01(v.u + du), v: clamp01(v.v + dv) })),
              },
              true
            );
          }}
          onTransformEnd={(e) => {
            const node = e.target as Konva.Line;
            const sx = node.scaleX();
            const sy = node.scaleY();
            const rot = (node.rotation() * Math.PI) / 180;
            const cosR = Math.cos(rot);
            const sinR = Math.sin(rot);
            const newCu = clamp01(node.x() / REF_MAP_PX);
            const newCv = clamp01(node.y() / REF_MAP_PX);
            node.scaleX(1);
            node.scaleY(1);
            node.rotation(0);
            const nextVerts = d.vertices.map((v) => {
              const lx = (v.u - d.center.u) * sx;
              const ly = (v.v - d.center.v) * sy;
              return {
                u: clamp01(newCu + lx * cosR - ly * sinR),
                v: clamp01(newCv + lx * sinR + ly * cosR),
              };
            });
            updateDrawing(
              d.id,
              { center: { u: newCu, v: newCv }, vertices: nextVerts, rotation: 0 },
              true
            );
          }}
        />
      );
    }

    if (d.kind === 'text') {
      return (
        <Text
          {...common}
          x={d.position.u * REF_MAP_PX}
          y={d.position.v * REF_MAP_PX}
          text={d.text}
          fontSize={d.fontSize}
          fontStyle="bold"
          fontFamily="Inter, system-ui, sans-serif"
          fill={d.color}
          stroke="#0B0E14"
          strokeWidth={isSel ? 2.4 : 1.5}
          opacity={d.opacity}
          rotation={(d.rotation * 180) / Math.PI}
          onDragEnd={(e) => {
            updateDrawing(
              d.id,
              {
                position: {
                  u: clamp01(e.target.x() / REF_MAP_PX),
                  v: clamp01(e.target.y() / REF_MAP_PX),
                },
              },
              true
            );
          }}
          onTransformEnd={(e) => {
            const node = e.target as Konva.Text;
            const scale = (Math.abs(node.scaleX()) + Math.abs(node.scaleY())) / 2;
            node.scaleX(1);
            node.scaleY(1);
            updateDrawing(
              d.id,
              {
                position: {
                  u: clamp01(node.x() / REF_MAP_PX),
                  v: clamp01(node.y() / REF_MAP_PX),
                },
                fontSize: Math.max(10, d.fontSize * scale),
                rotation: (node.rotation() * Math.PI) / 180,
              },
              true
            );
          }}
        />
      );
    }

    return null;
  };

  // Compute screen coordinates for floating QuickShape badge
  const quickBadgeScreen = useMemo(() => {
    if (!quickPreview) return null;
    const p = uvToStage(quickPreview.anchor);
    return { x: p.x, y: p.y - 26 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickPreview, view.x, view.y, view.scale]);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full bg-[#070A0F] overflow-hidden touch-canvas ${cursorClass} ${
        isDragOver ? 'ring-2 ring-inset ring-cyan-400' : ''
      }`}
      onContextMenu={(e) => e.preventDefault()}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <Stage
        ref={stageRef}
        width={size.width}
        height={size.height}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          setCursorUV(null);
          if (isDrawingRef.current) handlePointerUp();
        }}
        onDblClick={handleDblClick}
      >
        <Layer>
          <Group x={view.x} y={view.y} scaleX={view.scale} scaleY={view.scale}>
            {/* Subtle Map Border Shadow */}
            <Rect
              x={-2}
              y={-2}
              width={REF_MAP_PX + 4}
              height={REF_MAP_PX + 4}
              stroke="#1F2937"
              strokeWidth={4 * inverseScale}
              shadowColor="#000000"
              shadowBlur={40}
              shadowOpacity={0.85}
              listening={false}
            />

            {/* Official 4K / Custom / Procedural Tactical Map Texture */}
            <KonvaImage
              name="map-bg"
              image={mapAssets.diffuseImage ?? mapAssets.textureCanvas}
              width={REF_MAP_PX}
              height={REF_MAP_PX}
            />

            {/* Native 8K (8192x8192) Deep-Zoom Tiles streamed seamlessly when zoomed in */}
            {visibleHighResTiles.map((tile) => (
              <KonvaImage
                key={tile.key}
                name="map-bg"
                image={tile.img}
                x={tile.c * (REF_MAP_PX / 4)}
                y={tile.r * (REF_MAP_PX / 4)}
                width={REF_MAP_PX / 4}
                height={REF_MAP_PX / 4}
                listening={false}
              />
            ))}

            {/* Tactical Grid Layer (1km major + 100m sub-grid at zoom > 1.35x) */}
            {layers.grid.visible && (
              <Group listening={false}>
                {/* 100m sub-grid */}
                {view.scale > 1.35 &&
                  Array.from({ length: mapDef.gridDivisions * mapDef.subGridPerSquare + 1 }).map(
                    (_, i) => {
                      const total = mapDef.gridDivisions * mapDef.subGridPerSquare;
                      if (i % mapDef.subGridPerSquare === 0) return null;
                      const pos = (i / total) * REF_MAP_PX;
                      return (
                        <React.Fragment key={`sg-${i}`}>
                          <Line
                            points={[pos, 0, pos, REF_MAP_PX]}
                            stroke="rgba(255,255,255,0.10)"
                            strokeWidth={0.7 * inverseScale}
                          />
                          <Line
                            points={[0, pos, REF_MAP_PX, pos]}
                            stroke="rgba(255,255,255,0.10)"
                            strokeWidth={0.7 * inverseScale}
                          />
                        </React.Fragment>
                      );
                    }
                  )}

                {/* 1km major grid + A-H / 1-8 coordinate labels */}
                {Array.from({ length: mapDef.gridDivisions + 1 }).map((_, i) => {
                  const pos = (i / mapDef.gridDivisions) * REF_MAP_PX;
                  const cell = REF_MAP_PX / mapDef.gridDivisions;
                  return (
                    <React.Fragment key={`mg-${i}`}>
                      <Line
                        points={[pos, 0, pos, REF_MAP_PX]}
                        stroke="rgba(226,232,240,0.28)"
                        strokeWidth={1.1 * inverseScale}
                      />
                      <Line
                        points={[0, pos, REF_MAP_PX, pos]}
                        stroke="rgba(226,232,240,0.28)"
                        strokeWidth={1.1 * inverseScale}
                      />
                      {i < mapDef.gridDivisions && (
                        <>
                          <Text
                            x={pos + cell / 2 - 8 * labelScale}
                            y={6 * labelScale}
                            text={String.fromCharCode(65 + i)}
                            fontSize={12 * labelScale}
                            fontFamily="JetBrains Mono, monospace"
                            fontStyle="bold"
                            fill="rgba(248,250,252,0.72)"
                            shadowColor="#000"
                            shadowBlur={4}
                          />
                          <Text
                            x={6 * labelScale}
                            y={pos + cell / 2 - 6 * labelScale}
                            text={String(i + 1)}
                            fontSize={12 * labelScale}
                            fontFamily="JetBrains Mono, monospace"
                            fontStyle="bold"
                            fill="rgba(248,250,252,0.72)"
                            shadowColor="#000"
                            shadowBlur={4}
                          />
                        </>
                      )}
                    </React.Fragment>
                  );
                })}
              </Group>
            )}

            {/* Vehicle Spawns Layer (Garages, Roads, Boats) */}
            {layers.vehicles.visible && (
              <Group listening={false}>
                {vehicleSpawns.map((vs) => {
                  const vx = vs.u * REF_MAP_PX;
                  const vy = vs.v * REF_MAP_PX;
                  if (vs.type === 'garage') {
                    const sz = 6.2 * labelScale;
                    return (
                      <Group key={vs.id} x={vx} y={vy}>
                        <Rect
                          x={-sz}
                          y={-sz}
                          width={sz * 2}
                          height={sz * 2}
                          fill="#F59E0B"
                          stroke="#0B0E14"
                          strokeWidth={1.3 * labelScale}
                          cornerRadius={2.2 * labelScale}
                        />
                        <Text
                          text="G"
                          fontSize={8.5 * labelScale}
                          fontFamily="JetBrains Mono, monospace"
                          fontStyle="bold"
                          fill="#0B0E14"
                          width={sz * 2}
                          align="center"
                          offsetX={sz}
                          offsetY={4.2 * labelScale}
                        />
                      </Group>
                    );
                  }
                  if (vs.type === 'boat') {
                    return (
                      <Circle
                        key={vs.id}
                        x={vx}
                        y={vy}
                        radius={3.8 * labelScale}
                        fill="#38BDF8"
                        stroke="#0B0E14"
                        strokeWidth={1.1 * labelScale}
                        opacity={0.9}
                      />
                    );
                  }
                  return (
                    <Circle
                      key={vs.id}
                      x={vx}
                      y={vy}
                      radius={3.2 * labelScale}
                      fill="#84CC16"
                      stroke="#0B0E14"
                      strokeWidth={1.0 * labelScale}
                      opacity={0.85}
                    />
                  );
                })}
              </Group>
            )}

            {/* Compound Names Layer */}
            {layers.compounds.visible && (
              <Group listening={false}>
                {mapDef.compounds.map((c) => {
                  const cx = c.u * REF_MAP_PX;
                  const cy = c.v * REF_MAP_PX;
                  const isMajor = c.tier === 'major';
                  const fs = (isMajor ? 11.5 : 9) * labelScale;
                  return (
                    <Group key={c.id} x={cx} y={cy}>
                      <Circle
                        radius={(isMajor ? 2.8 : 1.8) * labelScale}
                        fill={isMajor ? '#F59E0B' : '#CBD5E1'}
                        opacity={0.9}
                      />
                      <Text
                        text={c.name.toUpperCase()}
                        fontSize={fs}
                        fontFamily="Inter, system-ui, sans-serif"
                        fontStyle={isMajor ? 'bold' : 'normal'}
                        fill={isMajor ? '#FFFFFF' : 'rgba(226,232,240,0.82)'}
                        offsetX={(c.name.length * fs * 0.31)}
                        y={-fs - 3 * labelScale}
                        stroke="#0B0E14"
                        strokeWidth={isMajor ? 2.4 * labelScale : 1.6 * labelScale}
                        fillAfterStrokeEnabled
                      />
                    </Group>
                  );
                })}
              </Group>
            )}

            {/* Safe Zones Layer (Circles 1–9 + Inverted Blue Zone Tint) */}
            {layers.zones.visible && (
              <Group>
                {/* Blue Zone Tint outside active interpolated Blue Zone */}
                {zoneDisplay.showBlueZoneTint && (
                  <Shape
                    listening={false}
                    sceneFunc={(ctx) => {
                      const bx = blueZoneState.center.u * REF_MAP_PX;
                      const by = blueZoneState.center.v * REF_MAP_PX;
                      const br = Math.max(0, blueZoneState.radiusNorm * REF_MAP_PX);
                      ctx.beginPath();
                      ctx.rect(0, 0, REF_MAP_PX, REF_MAP_PX);
                      if (br > 0.5) {
                        ctx.moveTo(bx + br, by);
                        ctx.arc(bx, by, br, 0, Math.PI * 2, true);
                      }
                      ctx.fillStyle = 'rgba(29, 128, 255, 0.24)';
                      ctx.fill('evenodd');
                    }}
                  />
                )}

                {/* Concentric Zone Rings */}
                {visibleZones.map((z) => {
                  const cx = z.center.u * REF_MAP_PX;
                  const cy = z.center.v * REF_MAP_PX;
                  const r = z.radiusNorm * REF_MAP_PX;
                  const isActive = z.phase === activePhase;
                  const isNext = z.phase === activePhase + 1;
                  const isFinal = z.phase === 9;

                  return (
                    <React.Fragment key={`zone-${z.phase}`}>
                      {isFinal ? (
                        <Group x={cx} y={cy} listening={false}>
                          <Line
                            points={[-14 * inverseScale, 0, 14 * inverseScale, 0]}
                            stroke="#FF2E54"
                            strokeWidth={2 * inverseScale}
                          />
                          <Line
                            points={[0, -14 * inverseScale, 0, 14 * inverseScale]}
                            stroke="#FF2E54"
                            strokeWidth={2 * inverseScale}
                          />
                          <Circle
                            radius={5 * inverseScale}
                            stroke="#FFFFFF"
                            strokeWidth={1.6 * inverseScale}
                          />
                        </Group>
                      ) : (
                        <Circle
                          x={cx}
                          y={cy}
                          radius={r}
                          listening={false}
                          stroke={
                            isActive
                              ? '#38BDF8'
                              : isNext
                              ? '#FFFFFF'
                              : 'rgba(226,232,240,0.34)'
                          }
                          strokeWidth={(isActive ? 2.6 : isNext ? 2.3 : 1.15) * inverseScale}
                          dash={isActive || isNext ? undefined : [6 * inverseScale, 5 * inverseScale]}
                          shadowColor={isActive ? '#00B4FF' : '#FFFFFF'}
                          shadowBlur={isActive || isNext ? 12 : 0}
                          shadowOpacity={isActive || isNext ? 0.65 : 0}
                        />
                      )}

                      {/* Phase label pill at top rim of ring */}
                      {!isFinal && r > 12 && (
                        <Text
                          x={cx - 10 * inverseScale}
                          y={cy - r - 14 * inverseScale}
                          text={`C${z.phase}`}
                          fontSize={10 * inverseScale}
                          fontFamily="JetBrains Mono, monospace"
                          fontStyle="bold"
                          fill={isActive ? '#38BDF8' : isNext ? '#FFFFFF' : 'rgba(203,213,225,0.65)'}
                          listening={false}
                        />
                      )}

                      {/* Interactive draggable center handle */}
                      {!layers.zones.locked && (tool === 'select' || tool === 'pan') && (
                        <Group
                          x={cx}
                          y={cy}
                          draggable
                          onDragStart={(e) => {
                            e.cancelBubble = true;
                            useStudioStore.getState().pushHistory();
                          }}
                          onDragMove={(e) => {
                            e.cancelBubble = true;
                            moveZone(
                              z.phase,
                              { u: e.target.x() / REF_MAP_PX, v: e.target.y() / REF_MAP_PX },
                              false
                            );
                            const clamped = useStudioStore.getState().safeZones[z.phase - 1];
                            if (clamped) {
                              e.target.position({
                                x: clamped.center.u * REF_MAP_PX,
                                y: clamped.center.v * REF_MAP_PX,
                              });
                            }
                          }}
                          onDragEnd={(e) => {
                            e.cancelBubble = true;
                            moveZone(
                              z.phase,
                              { u: e.target.x() / REF_MAP_PX, v: e.target.y() / REF_MAP_PX },
                              false
                            );
                            const clamped = useStudioStore.getState().safeZones[z.phase - 1];
                            if (clamped) {
                              e.target.position({
                                x: clamped.center.u * REF_MAP_PX,
                                y: clamped.center.v * REF_MAP_PX,
                              });
                            }
                          }}
                        >
                          <Circle
                            radius={(isActive || isNext ? 7 : 5) * inverseScale}
                            fill={
                              z.locked
                                ? '#F59E0B'
                                : isFinal
                                ? '#FF2E54'
                                : isActive
                                ? '#00B4FF'
                                : isNext
                                ? '#FFFFFF'
                                : 'rgba(148,163,184,0.6)'
                            }
                            stroke={z.locked ? '#FFFFFF' : '#0B0E14'}
                            strokeWidth={(z.locked ? 2 : 1.6) * inverseScale}
                          />
                          <Text
                            x={9 * inverseScale}
                            y={-5 * inverseScale}
                            text={z.locked ? `C${z.phase} ★` : `C${z.phase}`}
                            fontSize={9 * inverseScale}
                            fontFamily="JetBrains Mono, monospace"
                            fontStyle="bold"
                            fill={z.locked ? '#FCD34D' : '#F8FAFC'}
                            listening={false}
                          />
                        </Group>
                      )}
                    </React.Fragment>
                  );
                })}

                {/* Animated Shrinking Blue Zone Ring */}
                {simProgress > 0 && activePhase < 9 && (
                  <Circle
                    x={blueZoneState.center.u * REF_MAP_PX}
                    y={blueZoneState.center.v * REF_MAP_PX}
                    radius={blueZoneState.radiusNorm * REF_MAP_PX}
                    stroke="#00E5FF"
                    strokeWidth={3.2 * inverseScale}
                    shadowColor="#00E5FF"
                    shadowBlur={16}
                    listening={false}
                  />
                )}
              </Group>
            )}

            {/* Plane Path & Parachute Drop Corridors */}
            {layers.plane.visible && activePlane && (() => {
              const x1 = activePlane.start.u * REF_MAP_PX;
              const y1 = activePlane.start.v * REF_MAP_PX;
              const x2 = activePlane.end.u * REF_MAP_PX;
              const y2 = activePlane.end.v * REF_MAP_PX;
              const dx = x2 - x1;
              const dy = y2 - y1;
              const len = Math.hypot(dx, dy);
              if (len < 10) return null;
              const angleRad = Math.atan2(dy, dx);
              const angleDeg = (angleRad * 180) / Math.PI;
              const pxPerMeter = REF_MAP_PX / mapDef.sizeMeters;
              const r1000 = 1000 * pxPerMeter;
              const r1500 = 1500 * pxPerMeter;

              return (
                <Group listening={false}>
                  {activePlane.showCorridors && (
                    <Group x={x1} y={y1} rotation={angleDeg}>
                      <Rect
                        x={0}
                        y={-r1500}
                        width={len}
                        height={r1500 * 2}
                        fill="rgba(250, 204, 21, 0.05)"
                        stroke="rgba(250, 204, 21, 0.28)"
                        strokeWidth={1 * inverseScale}
                        dash={[8 * inverseScale, 6 * inverseScale]}
                      />
                      <Rect
                        x={0}
                        y={-r1000}
                        width={len}
                        height={r1000 * 2}
                        fill="rgba(245, 158, 11, 0.07)"
                        stroke="rgba(245, 158, 11, 0.42)"
                        strokeWidth={1 * inverseScale}
                        dash={[5 * inverseScale, 5 * inverseScale]}
                      />
                      <Text
                        x={len * 0.5 - 22 * inverseScale}
                        y={-r1000 - 13 * inverseScale}
                        text="1000m"
                        fontSize={9 * inverseScale}
                        fontFamily="JetBrains Mono, monospace"
                        fill="#FBBF24"
                      />
                      <Text
                        x={len * 0.5 - 22 * inverseScale}
                        y={-r1500 - 13 * inverseScale}
                        text="1500m"
                        fontSize={9 * inverseScale}
                        fontFamily="JetBrains Mono, monospace"
                        fill="rgba(250,204,21,0.75)"
                      />
                    </Group>
                  )}

                  {/* Flight Path Core Line */}
                  <Line
                    points={[x1, y1, x2, y2]}
                    stroke="#FDE047"
                    strokeWidth={2.5 * inverseScale}
                    dash={[10 * inverseScale, 6 * inverseScale]}
                    shadowColor="#F59E0B"
                    shadowBlur={8}
                  />

                  {/* Directional Ticks along flight path */}
                  {Array.from({ length: Math.max(1, Math.floor(len / 95)) }).map((_, idx) => {
                    const t = (idx + 0.5) / Math.max(1, Math.floor(len / 95));
                    if (Math.abs(t - 0.5) < 0.08) return null;
                    const tx = x1 + dx * t;
                    const ty = y1 + dy * t;
                    return (
                      <Group key={`tick-${idx}`} x={tx} y={ty} rotation={angleDeg}>
                        <Line
                          points={[-5 * inverseScale, -4.5 * inverseScale, 2 * inverseScale, 0, -5 * inverseScale, 4.5 * inverseScale]}
                          stroke="#FDE047"
                          strokeWidth={1.8 * inverseScale}
                          lineCap="round"
                          lineJoin="round"
                        />
                      </Group>
                    );
                  })}

                  {/* Airplane Icon at midpoint */}
                  <Group x={(x1 + x2) / 2} y={(y1 + y2) / 2} rotation={angleDeg + 90} scaleX={inverseScale * 1.15} scaleY={inverseScale * 1.15}>
                    <Path
                      data="M0,-12 L2.6,-4 L11,2 L11,4.5 L2.6,1.5 L2,8 L5.2,10.5 L5.2,12 L0,10.2 L-5.2,12 L-5.2,10.5 L-2,8 L-2.6,1.5 L-11,4.5 L-11,2 L-2.6,-4 Z"
                      fill="#FACC15"
                      stroke="#0B0E14"
                      strokeWidth={1.2}
                      shadowColor="#000"
                      shadowBlur={6}
                    />
                  </Group>
                </Group>
              );
            })()}

            {/* Saved Rulers + Active Ruler Draft */}
            {[...rulers.map((r) => ({ id: r.id, pts: r.points })), ...(rulerDraft.length > 0 ? [{ id: 'draft', pts: rulerCursor ? [...rulerDraft, rulerCursor] : rulerDraft }] : [])].map(
              (r) => {
                if (r.pts.length < 2) return null;
                const totalMeters = polylineLengthMeters(r.pts, mapId);
                const last = r.pts[r.pts.length - 1];
                return (
                  <Group key={r.id} listening={false}>
                    <Line
                      points={flatPts(r.pts)}
                      stroke="#FACC15"
                      strokeWidth={2.2 * inverseScale}
                      dash={[7 * inverseScale, 5 * inverseScale]}
                    />
                    {r.pts.map((p, idx) => (
                      <Circle
                        key={idx}
                        x={p.u * REF_MAP_PX}
                        y={p.v * REF_MAP_PX}
                        radius={4 * inverseScale}
                        fill="#FACC15"
                        stroke="#0B0E14"
                        strokeWidth={1.2 * inverseScale}
                      />
                    ))}
                    <Text
                      x={last.u * REF_MAP_PX + 8 * inverseScale}
                      y={last.v * REF_MAP_PX - 14 * inverseScale}
                      text={`${Math.round(totalMeters)}m`}
                      fontSize={11 * inverseScale}
                      fontFamily="JetBrains Mono, monospace"
                      fontStyle="bold"
                      fill="#FDE047"
                      stroke="#0B0E14"
                      strokeWidth={2.5 * inverseScale}
                      fillAfterStrokeEnabled
                    />
                  </Group>
                );
              }
            )}

            {/* Drawings / Annotations Layer */}
            {layers.drawings.visible && (
              <Group>
                {drawings.map((d) => renderDrawingNode(d, false))}

                {/* Active Freehand Capture Stroke */}
                {activeStroke && activeStroke.length >= 2 && (
                  <Line
                    points={flatPts(activeStroke)}
                    stroke={color}
                    strokeWidth={
                      tool === 'highlighter' || strokeStyle === 'highlighter'
                        ? Math.max(10, strokeWidth * 2.6)
                        : strokeWidth
                    }
                    opacity={
                      tool === 'highlighter' || strokeStyle === 'highlighter'
                        ? Math.min(0.45, opacity * 0.45)
                        : opacity
                    }
                    tension={0.45}
                    lineCap="round"
                    lineJoin="round"
                    dash={getDashArray(strokeStyle, strokeWidth)}
                    listening={false}
                  />
                )}

                {/* QuickShape Live Preview (after 450ms snap, while pointer held!) */}
                {quickPreview && renderDrawingNode(quickPreview.draft, true)}

                {/* Arrow Tool Draft */}
                {arrowDraft && (
                  <Arrow
                    points={[
                      arrowDraft.start.u * REF_MAP_PX,
                      arrowDraft.start.v * REF_MAP_PX,
                      arrowDraft.end.u * REF_MAP_PX,
                      arrowDraft.end.v * REF_MAP_PX,
                    ]}
                    stroke={color}
                    fill={color}
                    strokeWidth={strokeWidth}
                    pointerLength={Math.max(12, strokeWidth * 3.4)}
                    pointerWidth={Math.max(10, strokeWidth * 2.8)}
                    opacity={opacity}
                    listening={false}
                  />
                )}

                {/* Tactical Icon Stamps */}
                {stamps.map((sp) => {
                  const meta = STAMP_META[sp.type];
                  const isSel = selectedObjectId === sp.id && selectedObjectKind === 'stamp';
                  return (
                    <Group
                      key={sp.id}
                      x={sp.position.u * REF_MAP_PX}
                      y={sp.position.v * REF_MAP_PX}
                      draggable={tool === 'select' && !layers.drawings.locked}
                      onClick={() => tool === 'select' && setSelection(sp.id, 'stamp')}
                      onDragEnd={(e) =>
                        moveStamp(
                          sp.id,
                          {
                            u: clamp01(e.target.x() / REF_MAP_PX),
                            v: clamp01(e.target.y() / REF_MAP_PX),
                          },
                          true
                        )
                      }
                    >
                      <Circle
                        radius={11 * inverseScale}
                        fill={meta.bg}
                        stroke={isSel ? '#FFFFFF' : '#0B0E14'}
                        strokeWidth={(isSel ? 2.5 : 1.6) * inverseScale}
                        shadowColor="#000"
                        shadowBlur={8}
                      />
                      <Text
                        text={meta.glyph}
                        fontSize={11 * inverseScale}
                        fontStyle="bold"
                        fill={meta.fg}
                        offsetX={4.5 * inverseScale}
                        offsetY={5.5 * inverseScale}
                        listening={false}
                      />
                    </Group>
                  );
                })}
              </Group>
            )}

            {/* Team Slot Markers Layer (1–16) */}
            {layers.teams.visible && (
              <Group>
                {teamMarkers.map((tm) => {
                  const cfg = teamConfigs.find((t) => t.slot === tm.slot) ?? teamConfigs[0];
                  const isSel = selectedObjectId === tm.id && selectedObjectKind === 'team';
                  return (
                    <Group
                      key={tm.id}
                      x={tm.position.u * REF_MAP_PX}
                      y={tm.position.v * REF_MAP_PX}
                      draggable={tool === 'select' && !layers.teams.locked}
                      onClick={() => tool === 'select' && setSelection(tm.id, 'team')}
                      onDragEnd={(e) =>
                        moveTeamMarker(
                          tm.id,
                          {
                            u: clamp01(e.target.x() / REF_MAP_PX),
                            v: clamp01(e.target.y() / REF_MAP_PX),
                          },
                          true
                        )
                      }
                    >
                      <Circle
                        radius={12.5 * inverseScale}
                        fill={cfg.color}
                        stroke={isSel ? '#FFFFFF' : '#0B0E14'}
                        strokeWidth={(isSel ? 3 : 2) * inverseScale}
                        shadowColor={cfg.color}
                        shadowBlur={10}
                        shadowOpacity={0.5}
                      />
                      <Text
                        text={`P${tm.playerIndex}`}
                        fontSize={10 * inverseScale}
                        fontFamily="JetBrains Mono, monospace"
                        fontStyle="bold"
                        fill="#0B0E14"
                        width={25 * inverseScale}
                        align="center"
                        offsetX={12.5 * inverseScale}
                        offsetY={5 * inverseScale}
                        listening={false}
                      />
                      <Rect
                        x={-28 * inverseScale}
                        y={13 * inverseScale}
                        width={56 * inverseScale}
                        height={13 * inverseScale}
                        fill="rgba(11,14,20,0.92)"
                        cornerRadius={3 * inverseScale}
                        stroke={cfg.color}
                        strokeWidth={0.8 * inverseScale}
                        listening={false}
                      />
                      <Text
                        text={`${tm.slot}·${cfg.tag} P${tm.playerIndex}`}
                        fontSize={7.8 * inverseScale}
                        fontFamily="JetBrains Mono, monospace"
                        fontStyle="bold"
                        fill="#FFFFFF"
                        width={56 * inverseScale}
                        align="center"
                        offsetX={28 * inverseScale}
                        y={15.5 * inverseScale}
                        listening={false}
                      />
                    </Group>
                  );
                })}
              </Group>
            )}

            {/* Transformer for editing vector shapes */}
            <Transformer
              ref={transformerRef}
              borderStroke="#00E5FF"
              anchorStroke="#00E5FF"
              anchorFill="#0B0E14"
              anchorSize={8}
              rotateEnabled
              keepRatio={false}
            />
          </Group>
        </Layer>
      </Stage>

      {/* Mobile/Touch Ruler Finish Button */}
      {tool === 'ruler' && rulerDraft.length >= 1 && (
        <div className="fixed left-1/2 bottom-20 -translate-x-1/2 z-40 flex items-center gap-1.5">
          {rulerDraft.length >= 2 && (
            <button
              onClick={() => {
                addRuler(rulerDraft);
                setRulerDraft([]);
                setRulerCursor(null);
              }}
              className="glass-panel px-3.5 py-2 rounded-full bg-amber-500 text-[#0B0E14] font-mono text-xs font-bold shadow-lg active:scale-95 transition"
            >
              Finish Ruler ({rulerDraft.length} pts)
            </button>
          )}
          <button
            onClick={() => {
              setRulerDraft([]);
              setRulerCursor(null);
            }}
            className="glass-panel px-3 py-2 rounded-full text-slate-200 font-mono text-xs active:scale-95 transition"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Custom Zone Deployment Mode Banner */}
      {zoneDeployPhase !== null && (
        <div className="fixed left-1/2 top-20 -translate-x-1/2 z-40 pointer-events-none px-4 py-1.5 rounded-full bg-cyan-500 text-[#0B0E14] font-mono text-xs font-bold shadow-[0_0_20px_rgba(6,182,212,0.6)]">
          Click map to deploy &amp; fix Circle {zoneDeployPhase} (Esc to cancel)
        </div>
      )}

      {/* QuickShape Snap Floating Badge */}
      {quickPreview && quickBadgeScreen && (
        <div
          className="fixed pointer-events-none z-50 px-2.5 py-1 rounded-full bg-cyan-500/95 text-[#0B0E14] font-mono text-[11px] font-bold shadow-[0_0_20px_rgba(0,229,255,0.65)] animate-snap-pill"
          style={{ left: quickBadgeScreen.x, top: quickBadgeScreen.y }}
        >
          {quickPreview.label} — Drag to Resize/Rotate
        </div>
      )}

      {/* Live Ruler Travel-Time Readout */}
      {rulerSummary && (
        <div className="fixed left-1/2 top-20 -translate-x-1/2 z-40 pointer-events-none glass-panel rounded-xl px-3.5 py-2 flex items-center gap-3 font-mono text-[11px]">
          <span className="text-amber-400 font-bold">{Math.round(rulerSummary.meters)}m</span>
          <span className="h-3 w-px bg-slate-700" />
          <span className="text-slate-300">
            FOOT <b className="text-white">{rulerSummary.times.foot}</b>
          </span>
          <span className="text-slate-300">
            UAZ <b className="text-cyan-300">{rulerSummary.times.uaz}</b>
          </span>
          <span className="text-slate-300">
            DACIA <b className="text-emerald-300">{rulerSummary.times.dacia}</b>
          </span>
          <span className="text-slate-300">
            BUGGY <b className="text-orange-300">{rulerSummary.times.buggy}</b>
          </span>
        </div>
      )}
    </div>
  );
});
