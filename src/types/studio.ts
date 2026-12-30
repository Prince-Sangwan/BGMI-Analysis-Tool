export type MapId = 'erangel' | 'miramar' | 'sanhok' | 'vikendi' | 'rondo';

export type ViewMode = '2d' | '3d' | 'split';

export type Interaction3DMode = 'orbit' | 'draw';

export type ToolId =
  | 'select'
  | 'pan'
  | 'pen'
  | 'highlighter'
  | 'arrow'
  | 'text'
  | 'eraser'
  | 'plane'
  | 'ruler'
  | 'team'
  | 'stamp';

export type EraserMode = 'object' | 'stroke';

export type StrokeStyle = 'solid' | 'dashed' | 'dotted' | 'highlighter';

export type LayerId = 'grid' | 'compounds' | 'vehicles' | 'zones' | 'plane' | 'teams' | 'drawings';

export type StampType =
  | 'vehicle'
  | 'highground'
  | 'danger'
  | 'smoke'
  | 'nade'
  | 'compound';

export type QuickShapeKind =
  | 'line'
  | 'arrow'
  | 'circle'
  | 'ellipse'
  | 'triangle'
  | 'rectangle'
  | 'polygon';

export type ShiftMode = 'random' | 'center' | 'hard';

/** Single source of truth normalized coordinate in [0, 1] x [0, 1] */
export interface NormalizedPoint {
  u: number;
  v: number;
}

export interface CompoundDef {
  id: string;
  name: string;
  u: number;
  v: number;
  tier: 'major' | 'minor';
}

export interface ZonePhaseSpec {
  phase: number; // 1..9
  /** Reference diameter in meters on an 8000m x 8000m map */
  diameter8k: number;
  /** Scaled diameter in meters for the current map */
  diameterMeters: number;
  /** Normalized radius relative to map width (diameter / (2 * mapSize)) */
  radiusNorm: number;
  waitSeconds: number;
  shrinkSeconds: number;
  dps: number;
  label: string;
}

export interface MapDefinition {
  id: MapId;
  name: string;
  sizeMeters: number;
  gridDivisions: number; // 8 for 8x8, 6 for 6x6, 4 for 4x4
  subGridPerSquare: number; // 10 -> 100m sub-grid when grid sq = 1km
  elevationMaxMeters: number;
  defaultElevationScale: number;
  themeColor: string;
  badge: string;
  palette: {
    waterDeep: string;
    waterShallow: string;
    sand: string;
    lowland: string;
    midland: string;
    highland: string;
    peak: string;
    road: string;
    roadOutline: string;
    urban: string;
    river: string;
    forest: string;
  };
  compounds: CompoundDef[];
  description: string;
}

export interface SafeZone {
  phase: number; // 1..9
  center: NormalizedPoint;
  radiusNorm: number; // 0 for Circle 9
  /** When true, Random / Center / Hard Shift will NOT move this circle */
  locked?: boolean;
}

export interface BaseDrawing {
  id: string;
  color: string;
  strokeWidth: number; // base pixel width on 1024px map reference
  opacity: number;
  strokeStyle: StrokeStyle;
  locked?: boolean;
  label?: string;
}

export interface FreehandDrawing extends BaseDrawing {
  kind: 'freehand';
  points: NormalizedPoint[];
  /** Optional pressure/smooth flag */
  isHighlighter?: boolean;
}

export interface LineDrawing extends BaseDrawing {
  kind: 'line' | 'arrow';
  start: NormalizedPoint;
  end: NormalizedPoint;
}

export interface EllipseDrawing extends BaseDrawing {
  kind: 'circle' | 'ellipse';
  center: NormalizedPoint;
  rx: number; // normalized radius X
  ry: number; // normalized radius Y (equals rx for circle)
  rotation: number; // radians
  fillOpacity?: number;
}

export interface PolygonDrawing extends BaseDrawing {
  kind: 'triangle' | 'rectangle' | 'polygon';
  center: NormalizedPoint;
  /** Vertices in normalized coordinates */
  vertices: NormalizedPoint[];
  rotation: number; // radians
  fillOpacity?: number;
}

export interface TextDrawing extends BaseDrawing {
  kind: 'text';
  position: NormalizedPoint;
  text: string;
  fontSize: number; // px on 1024 ref
  rotation: number;
}

export type DrawingObject =
  | FreehandDrawing
  | LineDrawing
  | EllipseDrawing
  | PolygonDrawing
  | TextDrawing;

export interface PlanePath {
  start: NormalizedPoint;
  end: NormalizedPoint;
  showCorridors: boolean;
}

export interface TeamSlotConfig {
  slot: number; // 1..16
  tag: string; // e.g. "SOUL", "GODL", "T03"
  color: string;
  splitNote: string; // e.g. "4-man", "2-2", "3-1"
}

export interface TeamMarker {
  id: string;
  slot: number; // 1..16
  /** Player number within the squad (1..4, max 4 players per team) */
  playerIndex: 1 | 2 | 3 | 4;
  position: NormalizedPoint;
  note?: string;
}

export interface TacticalStamp {
  id: string;
  type: StampType;
  position: NormalizedPoint;
  color: string;
  label?: string;
  /** Optional target for nade/smoke directional arc */
  target?: NormalizedPoint;
}

export interface RulerPath {
  id: string;
  points: NormalizedPoint[];
  color: string;
}

export interface LayerState {
  visible: boolean;
  locked: boolean;
}

export interface ZoneDisplayOptions {
  showAllCircles: boolean;
  activeAndNextOnly: boolean;
  showBlueZoneTint: boolean;
  freePlacement: boolean;
  avoidWater: boolean;
}

/** Undoable & JSON-exportable snapshot of the board */
export interface BoardSnapshot {
  mapId: MapId;
  safeZones: SafeZone[];
  drawings: DrawingObject[];
  planePath: PlanePath | null;
  teamConfigs: TeamSlotConfig[];
  teamMarkers: TeamMarker[];
  stamps: TacticalStamp[];
  rulers: RulerPath[];
}

export interface CustomMapMeta {
  hasCustomDiffuse: boolean;
  hasCustomHeightmap: boolean;
  diffuseName?: string;
  heightmapName?: string;
  updatedAt?: number;
}

export interface QuickShapePreview {
  kind: QuickShapeKind;
  label: string;
  anchor: NormalizedPoint;
  /** Current live shape data before release */
  draft: LineDrawing | EllipseDrawing | PolygonDrawing;
  snappedAt: number;
}
