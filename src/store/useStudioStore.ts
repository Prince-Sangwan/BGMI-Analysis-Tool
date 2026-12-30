import { create } from 'zustand';
import { DEFAULT_TEAM_CONFIGS, MAP_REGISTRY, getZoneSpecs } from '../data/mapRegistry';
import {
  BoardSnapshot,
  CustomMapMeta,
  DrawingObject,
  EraserMode,
  Interaction3DMode,
  LayerId,
  LayerState,
  MapId,
  NormalizedPoint,
  PlanePath,
  RulerPath,
  SafeZone,
  ShiftMode,
  StampType,
  StrokeStyle,
  TacticalStamp,
  TeamMarker,
  TeamSlotConfig,
  ToolId,
  ViewMode,
  ZoneDisplayOptions,
} from '../types/studio';
import { makeId } from '../utils/coords';
import {
  createInitialZones,
  enforceNewZoneMeta,
  generateZones,
  moveZoneWithConstraints,
  shiftSingleZone,
} from '../utils/zoneSimulator';
import { clamp01, clampCircle1InMap, clampCircleInsideParent, distUV } from '../utils/coords';
import { getOrCreateMapAssets, isWaterAt } from '../utils/proceduralMaps';

const STORAGE_KEY = 'bgmi_tactical_studio_board_v1';
const MAX_HISTORY = 50;

function isCompactViewport(): boolean {
  return typeof window !== 'undefined' && window.innerWidth < 768;
}

function cloneBoard(b: BoardSnapshot): BoardSnapshot {
  return JSON.parse(JSON.stringify(b)) as BoardSnapshot;
}

function defaultLayers(): Record<LayerId, LayerState> {
  return {
    grid: { visible: true, locked: false },
    compounds: { visible: true, locked: false },
    vehicles: { visible: true, locked: false },
    zones: { visible: true, locked: false },
    plane: { visible: true, locked: false },
    teams: { visible: true, locked: false },
    drawings: { visible: true, locked: false },
  };
}

function normalizeTeamMarkers(raw: unknown): TeamMarker[] {
  if (!Array.isArray(raw)) return [];
  const usedBySlot = new Map<number, Set<number>>();
  const out: TeamMarker[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const m = item as Partial<TeamMarker>;
    const slot = typeof m.slot === 'number' ? m.slot : 1;
    if (slot < 1 || slot > 16) continue;
    if (!usedBySlot.has(slot)) usedBySlot.set(slot, new Set());
    const used = usedBySlot.get(slot)!;
    if (used.size >= 4) continue;
    let pIdx = m.playerIndex;
    if (!pIdx || pIdx < 1 || pIdx > 4 || used.has(pIdx)) {
      const avail = ([1, 2, 3, 4] as const).find((n) => !used.has(n));
      if (!avail) continue;
      pIdx = avail;
    }
    used.add(pIdx);
    out.push({
      id: typeof m.id === 'string' ? m.id : makeId('tm'),
      slot,
      playerIndex: pIdx as 1 | 2 | 3 | 4,
      position: m.position ?? { u: 0.5, v: 0.5 },
      note: m.note,
    });
  }
  return out;
}

function createInitialBoard(mapId: MapId = 'erangel'): BoardSnapshot {
  return {
    mapId,
    safeZones: createInitialZones(mapId),
    drawings: [],
    planePath: null,
    teamConfigs: DEFAULT_TEAM_CONFIGS.map((t) => ({ ...t })),
    teamMarkers: [],
    stamps: [],
    rulers: [],
  };
}

function loadPersistedBoard(): BoardSnapshot {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialBoard('erangel');
    const parsed = JSON.parse(raw) as Partial<BoardSnapshot>;
    if (
      !parsed.mapId ||
      !MAP_REGISTRY[parsed.mapId] ||
      !Array.isArray(parsed.safeZones) ||
      parsed.safeZones.length !== 9
    ) {
      return createInitialBoard('erangel');
    }
    // Always enforce fixed New Zone Meta diameters & max 4 players per team
    const safeZones = enforceNewZoneMeta(parsed.safeZones, parsed.mapId);
    return {
      mapId: parsed.mapId,
      safeZones,
      drawings: Array.isArray(parsed.drawings) ? parsed.drawings : [],
      planePath: parsed.planePath ?? null,
      teamConfigs:
        Array.isArray(parsed.teamConfigs) && parsed.teamConfigs.length === 16
          ? parsed.teamConfigs
          : DEFAULT_TEAM_CONFIGS.map((t) => ({ ...t })),
      teamMarkers: normalizeTeamMarkers(parsed.teamMarkers),
      stamps: Array.isArray(parsed.stamps) ? parsed.stamps : [],
      rulers: Array.isArray(parsed.rulers) ? parsed.rulers : [],
    };
  } catch {
    return createInitialBoard('erangel');
  }
}

let saveTimer: number | null = null;
function scheduleSave(board: BoardSnapshot) {
  if (typeof window === 'undefined') return;
  if (saveTimer !== null) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(board));
    } catch {
      // ignore quota issues
    }
  }, 250);
}

export interface StudioState {
  // Persisted / undoable board data (Single Source of Truth in normalized (u, v))
  mapId: MapId;
  safeZones: SafeZone[];
  drawings: DrawingObject[];
  planePath: PlanePath | null;
  teamConfigs: TeamSlotConfig[];
  teamMarkers: TeamMarker[];
  stamps: TacticalStamp[];
  rulers: RulerPath[];

  // History stacks
  past: BoardSnapshot[];
  future: BoardSnapshot[];

  // Viewport & UI state (not undoable)
  viewMode: ViewMode;
  interaction3DMode: Interaction3DMode;
  tool: ToolId;
  eraserMode: EraserMode;
  color: string;
  strokeWidth: number;
  opacity: number;
  strokeStyle: StrokeStyle;
  quickShapeEnabled: boolean;
  autoArrowhead: boolean;
  showCorridors: boolean;
  activeStampType: StampType;
  selectedTeamSlot: number; // 1..16
  selectedObjectId: string | null;
  selectedObjectKind: 'drawing' | 'team' | 'stamp' | null;

  // Zone simulation state
  activePhase: number; // 1..9
  zoneDeployPhase: number | null; // when set (1..9), clicking the map places & fixes that circle
  isSimulating: boolean;
  simSpeed: 1 | 2 | 4;
  simProgress: number; // 0..1 shrink progress between activePhase and activePhase+1
  zoneDisplay: ZoneDisplayOptions;

  // Layers
  layers: Record<LayerId, LayerState>;

  // Telemetry & UI chrome
  cursorUV: NormalizedPoint | null;
  zoom2D: number;
  elevationScale: number;
  leftToolbarOpen: boolean;
  rightPanelOpen: boolean;
  timelineOpen: boolean;
  topBarOpen: boolean;
  showSettingsModal: boolean;
  showHUD: boolean;
  mapAssetVersion: Record<MapId, number>;
  customMapsMeta: Partial<Record<MapId, CustomMapMeta>>;
  toast: { message: string; id: number } | null;

  // Snapshot helpers
  getBoardSnapshot: () => BoardSnapshot;
  pushHistory: () => void;
  undo: () => void;
  redo: () => void;

  // Board mutators
  setMapId: (mapId: MapId, resetZones?: boolean) => void;
  loadBoardSnapshot: (snap: BoardSnapshot) => void;
  resetBoard: () => void;

  // Safe zone actions
  setActivePhase: (phase: number) => void;
  setZoneDeployPhase: (phase: number | null) => void;
  toggleZoneLock: (phase: number) => void;
  setZoneManual: (
    phase: number,
    center: NormalizedPoint,
    lockAfter?: boolean
  ) => void;
  shiftNextZone: (mode: ShiftMode) => void;
  setIsSimulating: (playing: boolean) => void;
  setSimSpeed: (speed: 1 | 2 | 4) => void;
  setSimProgress: (progress: number) => void;
  updateZoneDisplay: (patch: Partial<ZoneDisplayOptions>) => void;
  moveZone: (phase: number, center: NormalizedPoint, recordHistory?: boolean) => void;
  generateNewZones: (mode: ShiftMode) => void;

  // Drawing actions
  addDrawing: (obj: DrawingObject) => void;
  updateDrawing: (id: string, patch: Partial<DrawingObject>, recordHistory?: boolean) => void;
  removeDrawing: (id: string) => void;
  replaceDrawings: (drawings: DrawingObject[], recordHistory?: boolean) => void;
  clearDrawingsLayer: () => void;

  // Plane path actions
  setPlanePath: (path: PlanePath | null, recordHistory?: boolean) => void;
  setShowCorridors: (show: boolean) => void;

  // Team & Stamp actions
  updateTeamConfig: (slot: number, patch: Partial<TeamSlotConfig>) => void;
  addTeamMarker: (slot: number, position: NormalizedPoint) => void;
  moveTeamMarker: (id: string, position: NormalizedPoint, recordHistory?: boolean) => void;
  removeTeamMarker: (id: string) => void;
  addStamp: (type: StampType, position: NormalizedPoint, target?: NormalizedPoint) => void;
  moveStamp: (id: string, position: NormalizedPoint, recordHistory?: boolean) => void;
  removeStamp: (id: string) => void;

  // Ruler actions
  addRuler: (points: NormalizedPoint[]) => void;
  clearRulers: () => void;

  // Layer actions
  toggleLayerVisible: (id: LayerId) => void;
  toggleLayerLocked: (id: LayerId) => void;

  // Tool & UI actions
  setViewMode: (mode: ViewMode) => void;
  setInteraction3DMode: (mode: Interaction3DMode) => void;
  setTool: (tool: ToolId) => void;
  setEraserMode: (mode: EraserMode) => void;
  setColor: (color: string) => void;
  setStrokeWidth: (w: number) => void;
  setOpacity: (o: number) => void;
  setStrokeStyle: (s: StrokeStyle) => void;
  setQuickShapeEnabled: (enabled: boolean) => void;
  setAutoArrowhead: (enabled: boolean) => void;
  setActiveStampType: (type: StampType) => void;
  setSelectedTeamSlot: (slot: number) => void;
  setSelection: (id: string | null, kind?: 'drawing' | 'team' | 'stamp' | null) => void;
  deleteSelected: () => void;
  setCursorUV: (p: NormalizedPoint | null) => void;
  setZoom2D: (z: number) => void;
  setElevationScale: (s: number) => void;
  setLeftToolbarOpen: (open: boolean) => void;
  setRightPanelOpen: (open: boolean) => void;
  setTimelineOpen: (open: boolean) => void;
  setTopBarOpen: (open: boolean) => void;
  setShowSettingsModal: (open: boolean) => void;
  setShowHUD: (show: boolean) => void;
  collapseAllPanels: () => void;
  bumpMapAssetVersion: (mapId: MapId, meta?: CustomMapMeta) => void;
  showToast: (message: string) => void;
}

const initial = loadPersistedBoard();

const snapFromState = (s: StudioState): BoardSnapshot => ({
  mapId: s.mapId,
  safeZones: s.safeZones,
  drawings: s.drawings,
  planePath: s.planePath,
  teamConfigs: s.teamConfigs,
  teamMarkers: s.teamMarkers,
  stamps: s.stamps,
  rulers: s.rulers,
});

export const useStudioStore = create<StudioState>((set, get) => ({
  mapId: initial.mapId,
  safeZones: initial.safeZones,
  drawings: initial.drawings,
  planePath: initial.planePath,
  teamConfigs: initial.teamConfigs,
  teamMarkers: initial.teamMarkers,
  stamps: initial.stamps,
  rulers: initial.rulers,

  past: [],
  future: [],

  viewMode: '2d',
  interaction3DMode: 'orbit',
  tool: 'select',
  eraserMode: 'object',
  color: '#00E5FF',
  strokeWidth: 4,
  opacity: 1,
  strokeStyle: 'solid',
  quickShapeEnabled: true,
  autoArrowhead: false,
  showCorridors: true,
  activeStampType: 'vehicle',
  selectedTeamSlot: 1,
  selectedObjectId: null,
  selectedObjectKind: null,

  activePhase: 1,
  zoneDeployPhase: null,
  isSimulating: false,
  simSpeed: 1,
  simProgress: 0,
  zoneDisplay: {
    showAllCircles: true,
    activeAndNextOnly: false,
    showBlueZoneTint: true,
    freePlacement: false,
    avoidWater: true,
  },

  layers: defaultLayers(),

  cursorUV: null,
  zoom2D: 1,
  elevationScale: MAP_REGISTRY[initial.mapId].defaultElevationScale,
  leftToolbarOpen: !isCompactViewport(),
  rightPanelOpen: !isCompactViewport(),
  timelineOpen: !isCompactViewport(),
  topBarOpen: true,
  showSettingsModal: false,
  showHUD: true,
  mapAssetVersion: { erangel: 1, miramar: 1, sanhok: 1, vikendi: 1, rondo: 1 },
  customMapsMeta: {},
  toast: null,

  getBoardSnapshot: () => cloneBoard(snapFromState(get())),

  pushHistory: () =>
    set((s) => ({
      past: [...s.past.slice(-(MAX_HISTORY - 1)), cloneBoard(snapFromState(s))],
      future: [],
    })),

  undo: () => {
    const s = get();
    if (s.past.length === 0) return;
    const prev = s.past[s.past.length - 1];
    const current = cloneBoard(snapFromState(s));
    scheduleSave(prev);
    set({
      ...prev,
      past: s.past.slice(0, -1),
      future: [current, ...s.future.slice(0, MAX_HISTORY - 1)],
      selectedObjectId: null,
      selectedObjectKind: null,
    });
    get().showToast('Undid last action');
  },

  redo: () => {
    const s = get();
    if (s.future.length === 0) return;
    const next = s.future[0];
    const current = cloneBoard(snapFromState(s));
    scheduleSave(next);
    set({
      ...next,
      past: [...s.past, current].slice(-MAX_HISTORY),
      future: s.future.slice(1),
      selectedObjectId: null,
      selectedObjectKind: null,
    });
    get().showToast('Redid action');
  },

  setMapId: (mapId, resetZones = true) => {
    const s = get();
    if (s.mapId === mapId && !resetZones) return;
    s.pushHistory();
    const newZones = resetZones ? createInitialZones(mapId) : s.safeZones;
    const nextBoard: BoardSnapshot = {
      mapId,
      safeZones: newZones,
      drawings: resetZones ? [] : s.drawings,
      planePath: resetZones ? null : s.planePath,
      teamConfigs: s.teamConfigs,
      teamMarkers: resetZones ? [] : s.teamMarkers,
      stamps: resetZones ? [] : s.stamps,
      rulers: resetZones ? [] : s.rulers,
    };
    scheduleSave(nextBoard);
    set({
      ...nextBoard,
      activePhase: 1,
      isSimulating: false,
      simProgress: 0,
      selectedObjectId: null,
      selectedObjectKind: null,
      elevationScale: MAP_REGISTRY[mapId].defaultElevationScale,
    });
    get().showToast(`Switched map to ${MAP_REGISTRY[mapId].name}`);
  },

  loadBoardSnapshot: (snap) => {
    get().pushHistory();
    const clean = cloneBoard({
      ...snap,
      safeZones: enforceNewZoneMeta(snap.safeZones, snap.mapId),
      teamMarkers: normalizeTeamMarkers(snap.teamMarkers),
    });
    scheduleSave(clean);
    set({
      ...clean,
      activePhase: 1,
      isSimulating: false,
      simProgress: 0,
      selectedObjectId: null,
      selectedObjectKind: null,
      elevationScale: MAP_REGISTRY[clean.mapId]?.defaultElevationScale ?? 1.0,
    });
    get().showToast(`Loaded strategy board (${MAP_REGISTRY[clean.mapId]?.name ?? clean.mapId})`);
  },

  resetBoard: () => {
    const s = get();
    s.pushHistory();
    const fresh = createInitialBoard(s.mapId);
    scheduleSave(fresh);
    set({
      ...fresh,
      activePhase: 1,
      isSimulating: false,
      simProgress: 0,
      selectedObjectId: null,
      selectedObjectKind: null,
    });
    get().showToast('Board reset');
  },

  setActivePhase: (phase) =>
    set({
      activePhase: Math.min(9, Math.max(1, phase)),
      simProgress: 0,
    }),

  setZoneDeployPhase: (zoneDeployPhase) => set({ zoneDeployPhase }),

  toggleZoneLock: (phase) => {
    const s = get();
    s.pushHistory();
    const safeZones = s.safeZones.map((z) =>
      z.phase === phase ? { ...z, locked: !z.locked } : z
    );
    scheduleSave({ ...snapFromState(s), safeZones });
    set({ safeZones });
    const nowLocked = safeZones[phase - 1]?.locked;
    get().showToast(
      nowLocked
        ? `Circle ${phase} fixed (locked from random shifts)`
        : `Circle ${phase} unlocked`
    );
  },

  setZoneManual: (phase, center, lockAfter = true) => {
    const s = get();
    const idx = phase - 1;
    if (idx < 0 || idx >= s.safeZones.length) return;
    s.pushHistory();
    const specs = getZoneSpecs(s.mapId);
    const updated = s.safeZones.map((z, i) => ({
      ...z,
      center: { ...z.center },
      radiusNorm: specs[i].radiusNorm, // always enforce fixed New Zone Meta diameter
    }));
    const target = updated[idx];

    if (s.zoneDisplay.freePlacement) {
      target.center = { u: clamp01(center.u), v: clamp01(center.v) };
    } else if (idx === 0) {
      target.center = clampCircle1InMap(center, target.radiusNorm);
    } else {
      const parent = updated[idx - 1];
      target.center = clampCircleInsideParent(center, target.radiusNorm, parent.center, parent.radiusNorm);
    }
    if (lockAfter) target.locked = true;

    // Cascade any unlocked child circles inside the newly deployed parent
    if (!s.zoneDisplay.freePlacement) {
      for (let i = idx + 1; i < updated.length; i++) {
        if (updated[i].locked) continue;
        const prev = updated[i - 1];
        const curr = updated[i];
        const maxOffset = Math.max(0, prev.radiusNorm - curr.radiusNorm);
        if (distUV(curr.center, prev.center) > maxOffset) {
          curr.center = clampCircleInsideParent(curr.center, curr.radiusNorm, prev.center, prev.radiusNorm);
        }
      }
    }

    scheduleSave({ ...snapFromState(s), safeZones: updated });
    set({
      safeZones: updated,
      activePhase: phase,
      zoneDeployPhase: null,
      simProgress: 0,
      isSimulating: false,
    });
    if (lockAfter) {
      get().showToast(`Deployed & fixed Circle ${phase}`);
    }
  },

  shiftNextZone: (mode) => {
    const s = get();
    // Pick the first unlocked circle (or activePhase + 1 if all prior are locked/active)
    const firstUnlocked = s.safeZones.findIndex((z) => !z.locked);
    const targetPhase =
      firstUnlocked >= 0 ? firstUnlocked + 1 : Math.min(9, s.activePhase + 1);
    if (s.safeZones[targetPhase - 1]?.locked) {
      get().showToast('All circles are fixed — unlock one to shift');
      return;
    }
    s.pushHistory();
    const assets = getOrCreateMapAssets(s.mapId);
    const nextZones = shiftSingleZone(
      s.safeZones,
      targetPhase,
      s.mapId,
      mode,
      s.zoneDisplay.avoidWater,
      { isWater: (u, v) => isWaterAt(assets, u, v) }
    );
    scheduleSave({ ...snapFromState(s), safeZones: nextZones });
    set({
      safeZones: nextZones,
      activePhase: targetPhase,
      simProgress: 0,
      isSimulating: false,
    });
    get().showToast(`Shifted Circle ${targetPhase} (${mode}) — earlier fixed circles kept`);
  },

  setIsSimulating: (isSimulating) => set({ isSimulating }),
  setSimSpeed: (simSpeed) => set({ simSpeed }),
  setSimProgress: (simProgress) => set({ simProgress: Math.min(1, Math.max(0, simProgress)) }),

  updateZoneDisplay: (patch) =>
    set((s) => ({
      zoneDisplay: { ...s.zoneDisplay, ...patch },
    })),

  moveZone: (phase, center, recordHistory = false) => {
    if (recordHistory) get().pushHistory();
    set((s) => {
      const updated = moveZoneWithConstraints(
        s.safeZones,
        phase,
        center,
        s.zoneDisplay.freePlacement
      );
      const next = { ...snapFromState(s), safeZones: updated };
      scheduleSave(next);
      return { safeZones: updated };
    });
  },

  generateNewZones: (mode) => {
    const s = get();
    const lockedList = s.safeZones.filter((z) => z.locked).map((z) => `C${z.phase}`);
    if (lockedList.length === 9) {
      get().showToast('All circles C1–C9 are fixed — unlock a circle to shift');
      return;
    }
    s.pushHistory();
    const assets = getOrCreateMapAssets(s.mapId);
    const nextZones = generateZones(
      s.mapId,
      mode,
      s.zoneDisplay.avoidWater,
      {
        isWater: (u, v) => isWaterAt(assets, u, v),
      },
      s.safeZones
    );
    const next = { ...snapFromState(s), safeZones: nextZones };
    scheduleSave(next);
    set({ safeZones: nextZones, simProgress: 0, isSimulating: false });
    const modeLabel =
      mode === 'hard' ? 'Hard Shift' : mode === 'center' ? 'Center Shift' : 'Random Shift';
    if (lockedList.length > 0) {
      get().showToast(`${modeLabel} applied — kept fixed ${lockedList.join(', ')}`);
    } else {
      get().showToast(`${modeLabel} C1–C9 generated`);
    }
  },

  addDrawing: (obj) => {
    const s = get();
    if (s.layers.drawings.locked) {
      s.showToast('Drawings layer is locked');
      return;
    }
    s.pushHistory();
    set((st) => {
      const drawings = [...st.drawings, obj];
      scheduleSave({ ...snapFromState(st), drawings });
      return { drawings };
    });
  },

  updateDrawing: (id, patch, recordHistory = false) => {
    if (recordHistory) get().pushHistory();
    set((st) => {
      const drawings = st.drawings.map((d) =>
        d.id === id ? ({ ...d, ...patch } as DrawingObject) : d
      );
      scheduleSave({ ...snapFromState(st), drawings });
      return { drawings };
    });
  },

  removeDrawing: (id) => {
    get().pushHistory();
    set((st) => {
      const drawings = st.drawings.filter((d) => d.id !== id);
      scheduleSave({ ...snapFromState(st), drawings });
      return {
        drawings,
        selectedObjectId: st.selectedObjectId === id ? null : st.selectedObjectId,
        selectedObjectKind: st.selectedObjectId === id ? null : st.selectedObjectKind,
      };
    });
  },

  replaceDrawings: (drawings, recordHistory = true) => {
    if (recordHistory) get().pushHistory();
    set((st) => {
      scheduleSave({ ...snapFromState(st), drawings });
      return { drawings };
    });
  },

  clearDrawingsLayer: () => {
    const s = get();
    if (s.drawings.length === 0 && s.stamps.length === 0) return;
    s.pushHistory();
    set((st) => {
      scheduleSave({ ...snapFromState(st), drawings: [], stamps: [] });
      return {
        drawings: [],
        stamps: [],
        selectedObjectId: null,
        selectedObjectKind: null,
      };
    });
    s.showToast('Cleared annotations & stamps');
  },

  setPlanePath: (planePath, recordHistory = true) => {
    if (recordHistory) get().pushHistory();
    set((st) => {
      scheduleSave({ ...snapFromState(st), planePath });
      return { planePath };
    });
  },

  setShowCorridors: (showCorridors) =>
    set((st) => {
      const planePath = st.planePath ? { ...st.planePath, showCorridors } : null;
      if (planePath) scheduleSave({ ...snapFromState(st), planePath });
      return { showCorridors, planePath };
    }),

  updateTeamConfig: (slot, patch) => {
    set((st) => {
      const teamConfigs = st.teamConfigs.map((tc) =>
        tc.slot === slot ? { ...tc, ...patch } : tc
      );
      scheduleSave({ ...snapFromState(st), teamConfigs });
      return { teamConfigs };
    });
  },

  addTeamMarker: (slot, position) => {
    const s = get();
    if (s.layers.teams.locked) {
      s.showToast('Team Markers layer is locked');
      return;
    }
    const existing = s.teamMarkers.filter((m) => m.slot === slot);
    const used = new Set(existing.map((m) => m.playerIndex));
    const nextPlayer = ([1, 2, 3, 4] as const).find((n) => !used.has(n));
    const teamTag = s.teamConfigs.find((t) => t.slot === slot)?.tag ?? `T${slot}`;
    if (!nextPlayer) {
      s.showToast(`${teamTag} (#${slot}) already has 4/4 players on the map`);
      return;
    }
    s.pushHistory();
    const marker: TeamMarker = {
      id: makeId('tm'),
      slot,
      playerIndex: nextPlayer,
      position,
    };
    set((st) => {
      const teamMarkers = [...st.teamMarkers, marker];
      scheduleSave({ ...snapFromState(st), teamMarkers });
      return { teamMarkers, selectedObjectId: marker.id, selectedObjectKind: 'team' };
    });
    s.showToast(`Placed ${teamTag} — Player ${nextPlayer} (${existing.length + 1}/4)`);
  },

  moveTeamMarker: (id, position, recordHistory = false) => {
    if (recordHistory) get().pushHistory();
    set((st) => {
      const teamMarkers = st.teamMarkers.map((m) => (m.id === id ? { ...m, position } : m));
      scheduleSave({ ...snapFromState(st), teamMarkers });
      return { teamMarkers };
    });
  },

  removeTeamMarker: (id) => {
    get().pushHistory();
    set((st) => {
      const teamMarkers = st.teamMarkers.filter((m) => m.id !== id);
      scheduleSave({ ...snapFromState(st), teamMarkers });
      return {
        teamMarkers,
        selectedObjectId: st.selectedObjectId === id ? null : st.selectedObjectId,
        selectedObjectKind: st.selectedObjectId === id ? null : st.selectedObjectKind,
      };
    });
  },

  addStamp: (type, position, target) => {
    const s = get();
    if (s.layers.drawings.locked) {
      s.showToast('Drawings layer is locked');
      return;
    }
    s.pushHistory();
    const stamp: TacticalStamp = {
      id: makeId('st'),
      type,
      position,
      color: s.color,
      target,
    };
    set((st) => {
      const stamps = [...st.stamps, stamp];
      scheduleSave({ ...snapFromState(st), stamps });
      return { stamps, selectedObjectId: stamp.id, selectedObjectKind: 'stamp' };
    });
  },

  moveStamp: (id, position, recordHistory = false) => {
    if (recordHistory) get().pushHistory();
    set((st) => {
      const stamps = st.stamps.map((sp) => (sp.id === id ? { ...sp, position } : sp));
      scheduleSave({ ...snapFromState(st), stamps });
      return { stamps };
    });
  },

  removeStamp: (id) => {
    get().pushHistory();
    set((st) => {
      const stamps = st.stamps.filter((sp) => sp.id !== id);
      scheduleSave({ ...snapFromState(st), stamps });
      return {
        stamps,
        selectedObjectId: st.selectedObjectId === id ? null : st.selectedObjectId,
        selectedObjectKind: st.selectedObjectId === id ? null : st.selectedObjectKind,
      };
    });
  },

  addRuler: (points) => {
    if (points.length < 2) return;
    get().pushHistory();
    const ruler: RulerPath = { id: makeId('rl'), points, color: '#FACC15' };
    set((st) => {
      const rulers = [...st.rulers, ruler];
      scheduleSave({ ...snapFromState(st), rulers });
      return { rulers };
    });
  },

  clearRulers: () => {
    if (get().rulers.length === 0) return;
    get().pushHistory();
    set((st) => {
      scheduleSave({ ...snapFromState(st), rulers: [] });
      return { rulers: [] };
    });
  },

  toggleLayerVisible: (id) =>
    set((st) => ({
      layers: {
        ...st.layers,
        [id]: { ...st.layers[id], visible: !st.layers[id].visible },
      },
    })),

  toggleLayerLocked: (id) =>
    set((st) => ({
      layers: {
        ...st.layers,
        [id]: { ...st.layers[id], locked: !st.layers[id].locked },
      },
    })),

  setViewMode: (viewMode) => set({ viewMode }),
  setInteraction3DMode: (interaction3DMode) => set({ interaction3DMode }),
  setTool: (tool) =>
    set((st) => ({
      tool,
      // Auto-sync strokeStyle when switching between pen and highlighter
      strokeStyle:
        tool === 'highlighter'
          ? 'highlighter'
          : st.strokeStyle === 'highlighter'
          ? 'solid'
          : st.strokeStyle,
    })),
  setEraserMode: (eraserMode) => set({ eraserMode }),
  setColor: (color) => set({ color }),
  setStrokeWidth: (strokeWidth) => set({ strokeWidth }),
  setOpacity: (opacity) => set({ opacity }),
  setStrokeStyle: (strokeStyle) => set({ strokeStyle }),
  setQuickShapeEnabled: (quickShapeEnabled) => set({ quickShapeEnabled }),
  setAutoArrowhead: (autoArrowhead) => set({ autoArrowhead }),
  setActiveStampType: (activeStampType) => set({ activeStampType }),
  setSelectedTeamSlot: (selectedTeamSlot) => set({ selectedTeamSlot }),
  setSelection: (selectedObjectId, selectedObjectKind = null) =>
    set({ selectedObjectId, selectedObjectKind }),

  deleteSelected: () => {
    const s = get();
    if (!s.selectedObjectId || !s.selectedObjectKind) return;
    if (s.selectedObjectKind === 'drawing') s.removeDrawing(s.selectedObjectId);
    else if (s.selectedObjectKind === 'team') s.removeTeamMarker(s.selectedObjectId);
    else if (s.selectedObjectKind === 'stamp') s.removeStamp(s.selectedObjectId);
  },

  setCursorUV: (cursorUV) => set({ cursorUV }),
  setZoom2D: (zoom2D) => set({ zoom2D }),
  setElevationScale: (elevationScale) => set({ elevationScale }),
  setLeftToolbarOpen: (leftToolbarOpen) => set({ leftToolbarOpen }),
  setRightPanelOpen: (rightPanelOpen) => set({ rightPanelOpen }),
  setTimelineOpen: (timelineOpen) => set({ timelineOpen }),
  setTopBarOpen: (topBarOpen) => set({ topBarOpen }),
  setShowSettingsModal: (showSettingsModal) => set({ showSettingsModal }),
  setShowHUD: (showHUD) => set({ showHUD }),
  collapseAllPanels: () =>
    set({
      leftToolbarOpen: false,
      rightPanelOpen: false,
      timelineOpen: false,
    }),

  bumpMapAssetVersion: (mapId, meta) =>
    set((st) => ({
      mapAssetVersion: {
        ...st.mapAssetVersion,
        [mapId]: (st.mapAssetVersion[mapId] ?? 1) + 1,
      },
      customMapsMeta: meta
        ? { ...st.customMapsMeta, [mapId]: meta }
        : st.customMapsMeta,
    })),

  showToast: (message) => {
    const id = Date.now();
    set({ toast: { message, id } });
    window.setTimeout(() => {
      if (get().toast?.id === id) set({ toast: null });
    }, 2400);
  },
}));
