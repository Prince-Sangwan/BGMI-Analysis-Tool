import { useState } from 'react';
import {
  Crosshair,
  Dice5,
  Droplets,
  Eye,
  EyeOff,
  GripVertical,
  Layers,
  Lock,
  Radio,
  StepForward,
  Target,
  Trash2,
  Unlock,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { ESPORTS_COLORS, MAP_REGISTRY, getZoneSpecs } from '../data/mapRegistry';
import { useStudioStore } from '../store/useStudioStore';
import { LayerId } from '../types/studio';
import { formatCoordReadout, formatDuration, uvToMeters } from '../utils/coords';

const LAYER_LABELS: Array<{ id: LayerId; label: string }> = [
  { id: 'grid', label: 'Grid & Coordinates' },
  { id: 'compounds', label: 'Compound Names' },
  { id: 'vehicles', label: 'Vehicle Spawns' },
  { id: 'zones', label: 'Safe Zones (C1–C9)' },
  { id: 'plane', label: 'Plane Path' },
  { id: 'teams', label: 'Team Markers' },
  { id: 'drawings', label: 'Drawings / Ink' },
];

export function RightInspector() {
  const rightPanelOpen = useStudioStore((s) => s.rightPanelOpen);
  const mapId = useStudioStore((s) => s.mapId);
  const activePhase = useStudioStore((s) => s.activePhase);
  const zoneDeployPhase = useStudioStore((s) => s.zoneDeployPhase);
  const safeZones = useStudioStore((s) => s.safeZones);
  const zoneDisplay = useStudioStore((s) => s.zoneDisplay);
  const layers = useStudioStore((s) => s.layers);
  const teamConfigs = useStudioStore((s) => s.teamConfigs);
  const teamMarkers = useStudioStore((s) => s.teamMarkers);
  const selectedObjectId = useStudioStore((s) => s.selectedObjectId);
  const selectedObjectKind = useStudioStore((s) => s.selectedObjectKind);
  const drawings = useStudioStore((s) => s.drawings);
  const planePath = useStudioStore((s) => s.planePath);
  const rulers = useStudioStore((s) => s.rulers);

  const updateZoneDisplay = useStudioStore((s) => s.updateZoneDisplay);
  const setZoneDeployPhase = useStudioStore((s) => s.setZoneDeployPhase);
  const toggleZoneLock = useStudioStore((s) => s.toggleZoneLock);
  const setZoneManual = useStudioStore((s) => s.setZoneManual);
  const shiftNextZone = useStudioStore((s) => s.shiftNextZone);
  const generateNewZones = useStudioStore((s) => s.generateNewZones);
  const toggleLayerVisible = useStudioStore((s) => s.toggleLayerVisible);
  const toggleLayerLocked = useStudioStore((s) => s.toggleLayerLocked);
  const updateTeamConfig = useStudioStore((s) => s.updateTeamConfig);
  const setSelectedTeamSlot = useStudioStore((s) => s.setSelectedTeamSlot);
  const setTool = useStudioStore((s) => s.setTool);
  const setRightPanelOpen = useStudioStore((s) => s.setRightPanelOpen);
  const showToast = useStudioStore((s) => s.showToast);
  const updateDrawing = useStudioStore((s) => s.updateDrawing);
  const deleteSelected = useStudioStore((s) => s.deleteSelected);
  const setPlanePath = useStudioStore((s) => s.setPlanePath);
  const clearRulers = useStudioStore((s) => s.clearRulers);

  const [tab, setTab] = useState<'zones' | 'teams' | 'layers'>('zones');

  if (!rightPanelOpen) return null;

  const specs = getZoneSpecs(mapId);
  const activeSpec = specs[activePhase - 1] ?? specs[0];
  const activeZone = safeZones[activePhase - 1] ?? safeZones[0];
  const mapDef = MAP_REGISTRY[mapId];
  const activeZoneMeters = uvToMeters(activeZone.center, mapId);
  const lockedPhaseLabels = safeZones.filter((z) => z.locked).map((z) => `C${z.phase}`);
  const firstUnlockedPhase = safeZones.findIndex((z) => !z.locked) + 1;
  const selectedDrawing =
    selectedObjectKind === 'drawing' ? drawings.find((d) => d.id === selectedObjectId) : null;

  return (
    <>
      {/* Mobile backdrop tap-to-close */}
      <div
        className="fixed inset-0 z-20 bg-black/40 md:hidden"
        onClick={() => setRightPanelOpen(false)}
      />

      <aside className="fixed z-30 left-2 right-2 bottom-2 max-h-[70dvh] md:left-auto md:right-3 md:top-16 md:bottom-20 md:w-72 md:max-h-none glass-panel rounded-2xl flex flex-col overflow-hidden">
        {/* Mobile grab handle + close bar */}
        <div className="flex md:hidden items-center justify-between px-3 pt-2 pb-1">
          <span className="w-8" />
          <span className="w-10 h-1 rounded-full bg-slate-600/80" />
          <button
            onClick={() => setRightPanelOpen(false)}
            title="Close inspector"
            className="w-8 h-6 rounded-lg bg-slate-800/80 text-slate-300 flex items-center justify-center"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Segmented Tabs */}
      <div className="p-1.5 border-b border-slate-800 grid grid-cols-3 gap-1 shrink-0">
        <button
          onClick={() => setTab('zones')}
          className={`py-1.5 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 transition ${
            tab === 'zones'
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
              : 'text-slate-400 hover:bg-slate-800/80 hover:text-white border border-transparent'
          }`}
        >
          <Radio className="w-3 h-3" />
          Zones
        </button>
        <button
          onClick={() => setTab('teams')}
          className={`py-1.5 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 transition ${
            tab === 'teams'
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
              : 'text-slate-400 hover:bg-slate-800/80 hover:text-white border border-transparent'
          }`}
        >
          <Users className="w-3 h-3" />
          Teams
        </button>
        <button
          onClick={() => setTab('layers')}
          className={`py-1.5 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 transition ${
            tab === 'layers'
              ? 'bg-lime-500/20 text-lime-300 border border-lime-500/40'
              : 'text-slate-400 hover:bg-slate-800/80 hover:text-white border border-transparent'
          }`}
        >
          <Layers className="w-3 h-3" />
          Layers
        </button>
      </div>

      {/* Panel Body */}
      <div className="flex-1 overflow-y-auto tactical-scroll p-3 flex flex-col gap-3">
        {/* Selected Object Inspector */}
        {selectedDrawing && (
          <div className="rounded-xl bg-slate-900/90 border border-cyan-500/40 p-2.5 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase tracking-wider text-cyan-300">
                Selected: {selectedDrawing.kind}
              </span>
              <button
                onClick={deleteSelected}
                className="p-1 rounded hover:bg-rose-500/20 text-rose-400 transition"
                title="Delete selected (Del)"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {ESPORTS_COLORS.map((c) => (
                <button
                  key={c.hex}
                  onClick={() => updateDrawing(selectedDrawing.id, { color: c.hex }, true)}
                  className={`w-5 h-5 rounded-md border ${
                    selectedDrawing.color.toLowerCase() === c.hex.toLowerCase()
                      ? 'border-white scale-110'
                      : 'border-slate-700'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
            <div className="flex items-center gap-2 text-[10px] font-mono text-slate-400">
              <span>W</span>
              <input
                type="range"
                min={1}
                max={24}
                value={selectedDrawing.strokeWidth}
                onChange={(e) =>
                  updateDrawing(selectedDrawing.id, { strokeWidth: Number(e.target.value) })
                }
                className="flex-1 tactical-slider"
              />
              <span className="text-amber-400 w-7 text-right">{selectedDrawing.strokeWidth}px</span>
            </div>
            {selectedDrawing.kind === 'text' && (
              <input
                type="text"
                value={selectedDrawing.text}
                onChange={(e) => updateDrawing(selectedDrawing.id, { text: e.target.value })}
                className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-400"
              />
            )}
          </div>
        )}

        {tab === 'zones' && (
          <>
            {/* Active Phase Stats */}
            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-lg bg-blue-500/20 border border-blue-400/50 text-blue-300 font-mono font-bold text-xs flex items-center justify-center">
                    C{activePhase}
                  </span>
                  <div>
                    <div className="text-xs font-semibold text-white">{activeSpec.label}</div>
                    <div className="text-[10px] font-mono text-slate-400">
                      BGIS Esports Meta (15.2.1)
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => toggleZoneLock(activePhase)}
                    title={activeZone.locked ? 'Unlock circle so random shift can move it' : 'Fix/lock circle so random shift keeps it'}
                    className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold flex items-center gap-1 border transition ${
                      activeZone.locked
                        ? 'bg-amber-500/20 border-amber-400/70 text-amber-200'
                        : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:border-amber-400/50'
                    }`}
                  >
                    {activeZone.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                    {activeZone.locked ? 'FIXED' : 'FIX'}
                  </button>
                  {activePhase === 9 && <Crosshair className="w-4 h-4 text-rose-400" />}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 font-mono">
                <div className="rounded-lg bg-[#0B0E14]/90 border border-slate-800/90 p-2">
                  <div className="text-[9px] text-slate-500">DIAMETER</div>
                  <div className="text-sm font-bold text-white tabular-nums">
                    {activeSpec.diameterMeters}m
                  </div>
                </div>
                <div className="rounded-lg bg-[#0B0E14]/90 border border-slate-800/90 p-2">
                  <div className="text-[9px] text-slate-500">BLUE DPS</div>
                  <div className="text-sm font-bold text-rose-400 tabular-nums">
                    {activeSpec.dps.toFixed(1)}/s
                  </div>
                </div>
                <div className="rounded-lg bg-[#0B0E14]/90 border border-slate-800/90 p-2">
                  <div className="text-[9px] text-slate-500">WAIT TIME</div>
                  <div className="text-xs font-semibold text-amber-300 tabular-nums">
                    {formatDuration(activeSpec.waitSeconds)}
                  </div>
                </div>
                <div className="rounded-lg bg-[#0B0E14]/90 border border-slate-800/90 p-2">
                  <div className="text-[9px] text-slate-500">SHRINK TIME</div>
                  <div className="text-xs font-semibold text-cyan-300 tabular-nums">
                    {formatDuration(activeSpec.shrinkSeconds)}
                  </div>
                </div>
              </div>

              <div className="text-[10px] font-mono text-slate-400 flex items-center justify-between pt-1 border-t border-slate-800/80">
                <span>CENTER</span>
                <span className="text-slate-200">{formatCoordReadout(activeZone.center, mapId)}</span>
              </div>
            </div>

            {/* Custom Scrim Zone Deployment & Circle Locks */}
            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  Custom Scrim Deployment
                </span>
                {lockedPhaseLabels.length > 0 && (
                  <span className="text-[9px] font-mono text-amber-300">
                    Fixed: {lockedPhaseLabels.join(',')}
                  </span>
                )}
              </div>

              <button
                onClick={() => {
                  const next = zoneDeployPhase === activePhase ? null : activePhase;
                  setZoneDeployPhase(next);
                  if (next !== null && typeof window !== 'undefined' && window.innerWidth < 768) {
                    setRightPanelOpen(false);
                  }
                }}
                className={`w-full py-2 md:py-1.5 px-2.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 border transition ${
                  zoneDeployPhase === activePhase
                    ? 'bg-cyan-500 text-[#0B0E14] border-cyan-300 shadow-[0_0_12px_rgba(6,182,212,0.45)]'
                    : 'bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-500/40 text-cyan-200'
                }`}
              >
                <Target className="w-3.5 h-3.5" />
                {zoneDeployPhase === activePhase
                  ? `Click Map to Place C${activePhase}...`
                  : `Deploy & Fix C${activePhase} on Map`}
              </button>

              {/* Exact manual center coordinate inputs (diameter fixed to zone meta) */}
              <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
                <label className="flex flex-col gap-0.5 text-slate-400">
                  <span>Center X (m)</span>
                  <input
                    type="number"
                    min={0}
                    max={mapDef.sizeMeters}
                    step={50}
                    value={Math.round(activeZoneMeters.x)}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isFinite(val)) return;
                      setZoneManual(
                        activePhase,
                        { u: val / mapDef.sizeMeters, v: activeZone.center.v },
                        false
                      );
                    }}
                    className="px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-white text-[10px] focus:outline-none focus:border-cyan-400"
                  />
                </label>
                <label className="flex flex-col gap-0.5 text-slate-400">
                  <span>Center Y (m)</span>
                  <input
                    type="number"
                    min={0}
                    max={mapDef.sizeMeters}
                    step={50}
                    value={Math.round(activeZoneMeters.y)}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isFinite(val)) return;
                      setZoneManual(
                        activePhase,
                        { u: activeZone.center.u, v: val / mapDef.sizeMeters },
                        false
                      );
                    }}
                    className="px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-white text-[10px] focus:outline-none focus:border-cyan-400"
                  />
                </label>
              </div>

              {/* Lock toggles for C1-C9 */}
              <div className="grid grid-cols-9 gap-0.5 pt-0.5">
                {safeZones.map((z) => (
                  <button
                    key={z.phase}
                    onClick={() => toggleZoneLock(z.phase)}
                    title={z.locked ? `C${z.phase} Fixed — Click to unlock` : `Click to fix/lock C${z.phase}`}
                    className={`py-1 rounded text-[9px] font-mono font-bold border transition ${
                      z.locked
                        ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                        : 'bg-slate-950/60 border-slate-800 text-slate-500 hover:text-slate-200'
                    }`}
                  >
                    {z.phase}
                  </button>
                ))}
              </div>
              <p className="text-[9px] text-slate-500 leading-tight">
                Lock C1 (amber) so Random / Hard Shift only rolls C2–C9 inside it.
              </p>
            </div>

            {/* Simulator Actions */}
            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 flex flex-col gap-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                Zone Shift Simulator
              </div>
              <button
                onClick={() => shiftNextZone('random')}
                className="w-full py-1.5 px-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 flex items-center justify-center gap-1.5 text-[10px] font-semibold text-amber-200 transition"
              >
                <StepForward className="w-3.5 h-3.5" />
                {firstUnlockedPhase > 0
                  ? `Shift Next Only (C${firstUnlockedPhase})`
                  : 'All Circles Fixed'}
              </button>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  onClick={() => generateNewZones('random')}
                  className="py-2 px-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 flex flex-col items-center gap-1 text-[10px] font-medium text-white transition"
                >
                  <Dice5 className="w-3.5 h-3.5 text-amber-400" />
                  Random
                </button>
                <button
                  onClick={() => generateNewZones('center')}
                  className="py-2 px-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 flex flex-col items-center gap-1 text-[10px] font-medium text-white transition"
                >
                  <Crosshair className="w-3.5 h-3.5 text-emerald-400" />
                  Center
                </button>
                <button
                  onClick={() => generateNewZones('hard')}
                  className="py-2 px-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 flex flex-col items-center gap-1 text-[10px] font-medium text-white transition"
                >
                  <Zap className="w-3.5 h-3.5 text-rose-400" />
                  Hard Shift
                </button>
              </div>

              <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer pt-1">
                <span className="flex items-center gap-1.5">
                  <Droplets className="w-3.5 h-3.5 text-cyan-400" />
                  Avoid Water / Unplayable
                </span>
                <input
                  type="checkbox"
                  checked={zoneDisplay.avoidWater}
                  onChange={(e) => updateZoneDisplay({ avoidWater: e.target.checked })}
                  className="accent-cyan-400"
                />
              </label>

              <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
                <span>Free Placement (VOD Override)</span>
                <input
                  type="checkbox"
                  checked={zoneDisplay.freePlacement}
                  onChange={(e) => updateZoneDisplay({ freePlacement: e.target.checked })}
                  className="accent-amber-400"
                />
              </label>
            </div>

            {/* Active Tool Utilities */}
            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 flex flex-col gap-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                Quick Utilities
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-300">
                <span>Plane Path</span>
                <button
                  onClick={() => setPlanePath(null)}
                  disabled={!planePath}
                  className="text-[10px] text-rose-400 hover:text-rose-300 disabled:opacity-30"
                >
                  Clear Path
                </button>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-300">
                <span>Distance Rulers ({rulers.length})</span>
                <button
                  onClick={clearRulers}
                  disabled={rulers.length === 0}
                  className="text-[10px] text-rose-400 hover:text-rose-300 disabled:opacity-30"
                >
                  Clear Rulers
                </button>
              </div>
              <p className="text-[10px] text-slate-500 leading-relaxed pt-1 border-t border-slate-800/80">
                Tip: Drag any circle center on the map to adjust. Double-click or right-click ends a
                multi-waypoint Ruler path.
              </p>
            </div>
          </>
        )}

        {tab === 'teams' && (
          <div className="flex flex-col gap-1.5">
            <div className="text-[10px] font-mono text-slate-400 mb-0.5">
              Drag team onto 2D/3D map (max 4 players: P1–P4)
            </div>
            {teamConfigs.map((tc) => {
              const count = teamMarkers.filter((m) => m.slot === tc.slot).length;
              const isFull = count >= 4;
              return (
                <div
                  key={tc.slot}
                  draggable={!isFull}
                  onDragStart={(e) => {
                    if (isFull) {
                      e.preventDefault();
                      return;
                    }
                    e.dataTransfer.setData('application/x-bgmi-team-slot', String(tc.slot));
                    e.dataTransfer.effectAllowed = 'copy';
                    setSelectedTeamSlot(tc.slot);
                  }}
                  title={
                    isFull
                      ? `${tc.tag} (#${tc.slot}) already has 4/4 players on the map`
                      : `Drag ${tc.tag} — Player ${count + 1} onto the map`
                  }
                  className={`rounded-lg bg-slate-900/80 border p-1.5 flex items-center gap-1.5 transition ${
                    isFull
                      ? 'border-emerald-500/40 opacity-75 cursor-not-allowed'
                      : 'border-slate-800 hover:border-cyan-500/50 cursor-grab active:cursor-grabbing'
                  }`}
                >
                  <GripVertical className="w-3 h-3 text-slate-600 shrink-0" />
                  <button
                    onClick={() => {
                      setSelectedTeamSlot(tc.slot);
                      setTool('team');
                      if (typeof window !== 'undefined' && window.innerWidth < 768 && !isFull) {
                        setRightPanelOpen(false);
                        showToast(`Tap map to place ${tc.tag} — P${count + 1}`);
                      }
                    }}
                    title={isFull ? `${tc.tag} full (4/4)` : `Select Slot ${tc.slot} to click/tap-place on map`}
                    className="w-7 h-7 md:w-6 md:h-6 rounded-full text-[10px] font-black text-[#0B0E14] shrink-0 shadow hover:scale-105 transition"
                    style={{ backgroundColor: tc.color }}
                  >
                    {tc.slot}
                  </button>
                  <input
                    type="text"
                    value={tc.tag}
                    maxLength={6}
                    onChange={(e) => updateTeamConfig(tc.slot, { tag: e.target.value.toUpperCase() })}
                    className="w-14 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-[11px] font-mono font-bold text-white focus:outline-none focus:border-cyan-400"
                  />
                  <input
                    type="text"
                    value={tc.splitNote}
                    maxLength={8}
                    onChange={(e) => updateTeamConfig(tc.slot, { splitNote: e.target.value })}
                    className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] font-mono text-slate-300 focus:outline-none focus:border-amber-400"
                    placeholder="4-man"
                  />
                  <input
                    type="color"
                    value={tc.color}
                    onChange={(e) => updateTeamConfig(tc.slot, { color: e.target.value })}
                    className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                    title="Team color"
                  />
                  <span
                    className={`text-[9px] font-mono px-1 rounded ${
                      isFull
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : count > 0
                        ? 'bg-cyan-500/20 text-cyan-300'
                        : 'bg-slate-800/80 text-slate-500'
                    }`}
                  >
                    {count}/4
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'layers' && (
          <div className="flex flex-col gap-1.5">
            <div className="text-[10px] font-mono text-slate-400 mb-0.5">
              Layer Visibility & Lock State
            </div>
            {LAYER_LABELS.map((l) => {
              const st = layers[l.id];
              return (
                <div
                  key={l.id}
                  className="rounded-xl bg-slate-900/80 border border-slate-800 px-2.5 py-2 flex items-center justify-between gap-2"
                >
                  <span
                    className={`text-xs font-medium ${
                      st.visible ? 'text-slate-100' : 'text-slate-500 line-through'
                    }`}
                  >
                    {l.label}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => toggleLayerVisible(l.id)}
                      title={st.visible ? 'Hide layer' : 'Show layer'}
                      className={`p-1.5 rounded-lg transition ${
                        st.visible
                          ? 'text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/20'
                          : 'text-slate-500 hover:bg-slate-800'
                      }`}
                    >
                      {st.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      onClick={() => toggleLayerLocked(l.id)}
                      title={st.locked ? 'Unlock layer' : 'Lock layer'}
                      className={`p-1.5 rounded-lg transition ${
                        st.locked
                          ? 'text-amber-300 bg-amber-500/15 hover:bg-amber-500/25'
                          : 'text-slate-500 hover:bg-slate-800'
                      }`}
                    >
                      {st.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              );
            })}
            <div className="mt-2 rounded-xl bg-slate-900/60 border border-slate-800 p-2.5 flex flex-col gap-1.5 text-[10px] font-mono text-slate-400">
              <div className="text-[9px] uppercase tracking-wider text-slate-300">
                Vehicle Spawn Legend
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-amber-500 border border-slate-900 inline-flex items-center justify-center text-[8px] font-black text-[#0B0E14]">G</span>
                <span>Guaranteed Garage</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-lime-400 border border-slate-900" />
                <span>Road Vehicle Spawn</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-400 border border-slate-900" />
                <span>Shoreline Boat Spawn</span>
              </div>
            </div>
          </div>
        )}
      </div>
      </aside>
    </>
  );
}
