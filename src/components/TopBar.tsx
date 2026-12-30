import React, { useRef, useState } from 'react';
import {
  Box,
  ChevronDown,
  ChevronUp,
  Columns2,
  Download,
  EyeOff,
  FolderOpen,
  Image as ImageIcon,
  Map as MapIcon,
  MoreVertical,
  PanelRightClose,
  PanelRightOpen,
  Redo2,
  RotateCcw,
  Save,
  Settings,
  Undo2,
} from 'lucide-react';
import { MAP_ORDER, MAP_REGISTRY } from '../data/mapRegistry';
import { useStudioStore } from '../store/useStudioStore';
import { BoardSnapshot, MapId, ViewMode } from '../types/studio';
import { formatCoordReadout } from '../utils/coords';

interface TopBarProps {
  onExportPng: () => void;
}

export function TopBar({ onExportPng }: TopBarProps) {
  const mapId = useStudioStore((s) => s.mapId);
  const viewMode = useStudioStore((s) => s.viewMode);
  const cursorUV = useStudioStore((s) => s.cursorUV);
  const zoom2D = useStudioStore((s) => s.zoom2D);
  const pastCount = useStudioStore((s) => s.past.length);
  const futureCount = useStudioStore((s) => s.future.length);
  const rightPanelOpen = useStudioStore((s) => s.rightPanelOpen);
  const topBarOpen = useStudioStore((s) => s.topBarOpen);
  const customMapsMeta = useStudioStore((s) => s.customMapsMeta);

  const setMapId = useStudioStore((s) => s.setMapId);
  const setViewMode = useStudioStore((s) => s.setViewMode);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const getBoardSnapshot = useStudioStore((s) => s.getBoardSnapshot);
  const loadBoardSnapshot = useStudioStore((s) => s.loadBoardSnapshot);
  const resetBoard = useStudioStore((s) => s.resetBoard);
  const setShowSettingsModal = useStudioStore((s) => s.setShowSettingsModal);
  const setRightPanelOpen = useStudioStore((s) => s.setRightPanelOpen);
  const setTopBarOpen = useStudioStore((s) => s.setTopBarOpen);
  const setShowHUD = useStudioStore((s) => s.setShowHUD);
  const showToast = useStudioStore((s) => s.showToast);

  const [mapMenuOpen, setMapMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentMap = MAP_REGISTRY[mapId];

  const handleSaveJson = () => {
    setMoreMenuOpen(false);
    const snap = getBoardSnapshot();
    const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bgmi-${mapId}-strategy-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Strategy saved as JSON');
  };

  const handleLoadJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as BoardSnapshot;
        if (!parsed.mapId || !MAP_REGISTRY[parsed.mapId] || !Array.isArray(parsed.safeZones)) {
          showToast('Invalid strategy JSON file');
          return;
        }
        loadBoardSnapshot(parsed);
      } catch {
        showToast('Failed to parse JSON file');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
    setMoreMenuOpen(false);
  };

  const handleSelectMap = (id: MapId) => {
    setMapMenuOpen(false);
    if (id !== mapId) setMapId(id, true);
  };

  const viewModes: Array<{ id: ViewMode; label: string; icon: React.ReactNode }> = [
    { id: '2d', label: '2D', icon: <MapIcon className="w-3.5 h-3.5" /> },
    { id: '3d', label: '3D', icon: <Box className="w-3.5 h-3.5" /> },
    { id: 'split', label: 'Split', icon: <Columns2 className="w-3.5 h-3.5" /> },
  ];

  // Retracted minimal top pill
  if (!topBarOpen) {
    return (
      <div className="fixed safe-top left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5">
        <button
          onClick={() => setTopBarOpen(true)}
          title="Expand top bar"
          className="glass-panel rounded-full px-3 py-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-white border border-slate-700/80 active:scale-95 transition"
        >
          <span
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: currentMap.themeColor }}
          />
          <span>{currentMap.name}</span>
          <ChevronDown className="w-3.5 h-3.5 text-amber-400" />
        </button>
        <button
          onClick={() => setShowHUD(false)}
          title="Hide all HUD toolbars for clean drawing"
          className="glass-panel rounded-full p-2 text-slate-300 hover:text-amber-300 active:scale-95 transition"
        >
          <EyeOff className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <header className="fixed safe-top safe-left safe-right z-40 flex items-center justify-between gap-1.5 pointer-events-none">
      {/* Hidden JSON file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleLoadJson}
        className="hidden"
      />

      {/* Left: Brand (tablet+) + Map Selector */}
      <div className="flex items-center gap-1.5 pointer-events-auto min-w-0">
        <div className="hidden sm:flex glass-panel rounded-xl px-2.5 py-1.5 items-center gap-2 shrink-0">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center shadow-[0_0_12px_rgba(245,158,11,0.45)]">
            <span className="font-black text-[11px] text-[#0B0E14] tracking-tighter">BG</span>
          </div>
          <div className="hidden lg:flex flex-col leading-none">
            <span className="text-[11px] font-bold tracking-wider text-white uppercase">
              BGMI Tactical Studio
            </span>
            <span className="text-[9px] font-mono text-amber-400/90 tracking-widest mt-0.5">
              2D + 3D VOD ANALYZER
            </span>
          </div>
        </div>

        {/* Map Dropdown */}
        <div className="relative">
          <button
            onClick={() => setMapMenuOpen((v) => !v)}
            className="glass-panel hover:border-amber-500/50 rounded-xl px-2.5 md:px-3 py-2 flex items-center gap-1.5 md:gap-2 transition active:scale-95"
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{
                backgroundColor: currentMap.themeColor,
                boxShadow: `0 0 8px ${currentMap.themeColor}`,
              }}
            />
            <span className="text-xs font-semibold text-white truncate max-w-[82px] sm:max-w-none">
              {currentMap.name}
            </span>
            <span className="hidden md:inline text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800/90 text-slate-300 border border-slate-700/80">
              {currentMap.badge}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>

          {mapMenuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMapMenuOpen(false)} />
              <div className="absolute left-0 top-full mt-2 w-[min(18rem,90vw)] glass-panel rounded-xl p-1.5 z-20 max-h-[70dvh] overflow-y-auto tactical-scroll">
                <div className="px-2.5 py-1.5 text-[10px] font-mono uppercase tracking-wider text-slate-400 border-b border-slate-800">
                  Select Esports Map
                </div>
                {MAP_ORDER.map((id) => {
                  const m = MAP_REGISTRY[id];
                  const active = id === mapId;
                  const custom = customMapsMeta[id];
                  return (
                    <button
                      key={id}
                      onClick={() => handleSelectMap(id)}
                      className={`w-full text-left px-2.5 py-2.5 md:py-2 rounded-lg flex items-start gap-2.5 transition ${
                        active
                          ? 'bg-amber-500/15 border border-amber-500/40'
                          : 'hover:bg-slate-800/80 border border-transparent'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full mt-1 shrink-0"
                        style={{ backgroundColor: m.themeColor }}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white">{m.name}</span>
                          <div className="flex items-center gap-1">
                            {(custom?.hasCustomDiffuse || custom?.hasCustomHeightmap) && (
                              <span className="text-[9px] font-mono px-1 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                                CUSTOM
                              </span>
                            )}
                            <span className="text-[10px] font-mono text-slate-400">{m.badge}</span>
                          </div>
                        </div>
                        <p className="text-[10px] text-slate-400 leading-snug mt-0.5 line-clamp-2">
                          {m.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Center: View Mode Switcher + Desktop Telemetry Readout */}
      <div className="flex items-center gap-2 pointer-events-auto shrink-0">
        <div className="glass-panel rounded-xl p-0.5 md:p-1 flex items-center gap-0.5 md:gap-1">
          {viewModes.map((vm) => {
            const active = viewMode === vm.id;
            return (
              <button
                key={vm.id}
                onClick={() => setViewMode(vm.id)}
                title={`${vm.label} (Tab toggles 2D/3D)`}
                className={`px-2 md:px-2.5 py-1.5 rounded-lg flex items-center gap-1 text-[11px] md:text-xs font-medium transition active:scale-95 ${
                  active
                    ? 'bg-amber-500 text-[#0B0E14] shadow-[0_0_12px_rgba(245,158,11,0.4)] font-semibold'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {vm.icon}
                <span className="hidden sm:inline">{vm.label}</span>
              </button>
            );
          })}
        </div>

        {/* Zoom & Live Coordinate Readout (Desktop) */}
        <div className="hidden xl:flex glass-panel rounded-xl px-3 py-2 items-center gap-3 font-mono text-[11px] tabular-nums">
          <span className="text-slate-400 flex items-center gap-1.5">
            ZOOM <span className="text-amber-400 font-semibold">{Math.round(zoom2D * 100)}%</span>
            <span
              title={
                zoom2D >= 1.55
                  ? 'Streaming native 8K (8192×8192) map tiles'
                  : 'Official 4K (4096×4096) base map'
              }
              className={`text-[9px] px-1 py-0.5 rounded border ${
                zoom2D >= 1.55
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                  : 'bg-slate-800/80 text-slate-400 border-slate-700'
              }`}
            >
              {zoom2D >= 1.55 ? '8K HD' : '4K'}
            </span>
          </span>
          <span className="h-3 w-px bg-slate-700" />
          <span className="text-cyan-300 min-w-[140px]">
            {cursorUV ? formatCoordReadout(cursorUV, mapId) : '-- | ----m, ----m'}
          </span>
        </div>
      </div>

      {/* Right: Undo/Redo, Actions, Hide HUD, Inspector */}
      <div className="flex items-center gap-1 pointer-events-auto shrink-0">
        {/* Undo / Redo (always visible!) */}
        <div className="glass-panel rounded-xl p-0.5 md:p-1 flex items-center gap-0.5">
          <button
            onClick={undo}
            disabled={pastCount === 0}
            title="Undo (Ctrl+Z)"
            className="p-1.5 md:p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-35 transition active:scale-95"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            onClick={redo}
            disabled={futureCount === 0}
            title="Redo (Ctrl+Y)"
            className="p-1.5 md:p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-35 transition active:scale-95"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <span className="hidden md:block h-4 w-px bg-slate-800 mx-0.5" />
          <button
            onClick={resetBoard}
            title="Reset current board"
            className="hidden md:flex p-1.5 rounded-lg text-slate-300 hover:bg-rose-500/20 hover:text-rose-300 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Desktop Import/Export/Settings */}
        <div className="hidden md:flex glass-panel rounded-xl p-1 items-center gap-0.5">
          <button
            onClick={() => fileInputRef.current?.click()}
            title="Load strategy JSON"
            className="px-2 py-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white flex items-center gap-1 text-xs transition"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="hidden 2xl:inline">Load</span>
          </button>
          <button
            onClick={handleSaveJson}
            title="Save strategy JSON"
            className="px-2 py-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white flex items-center gap-1 text-xs transition"
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden 2xl:inline">Save</span>
          </button>
          <button
            onClick={onExportPng}
            title="Export clean tactical PNG (HUD hidden)"
            className="px-2.5 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/35 flex items-center gap-1 text-xs font-medium transition"
          >
            {viewMode === '3d' ? (
              <Download className="w-3.5 h-3.5" />
            ) : (
              <ImageIcon className="w-3.5 h-3.5" />
            )}
            <span>PNG</span>
          </button>
        </div>

        <button
          onClick={() => setShowSettingsModal(true)}
          title="Custom Map & Heightmap Loader"
          className="hidden md:flex glass-panel hover:border-cyan-500/50 rounded-xl p-2 text-slate-300 hover:text-cyan-300 transition"
        >
          <Settings className="w-4 h-4" />
        </button>

        {/* Mobile Overflow Menu */}
        <div className="relative md:hidden">
          <button
            onClick={() => setMoreMenuOpen((v) => !v)}
            title="More options"
            className="glass-panel rounded-xl p-2 text-slate-200 active:scale-95 transition"
          >
            <MoreVertical className="w-4 h-4" />
          </button>
          {moreMenuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMoreMenuOpen(false)} />
              <div className="absolute right-0 top-full mt-2 w-48 glass-panel rounded-xl p-1.5 z-20 flex flex-col gap-0.5 text-xs">
                <button
                  onClick={() => {
                    setMoreMenuOpen(false);
                    onExportPng();
                  }}
                  className="px-2.5 py-2.5 rounded-lg hover:bg-slate-800 text-cyan-300 flex items-center gap-2 text-left"
                >
                  <ImageIcon className="w-4 h-4" /> Export PNG
                </button>
                <button
                  onClick={handleSaveJson}
                  className="px-2.5 py-2.5 rounded-lg hover:bg-slate-800 text-slate-200 flex items-center gap-2 text-left"
                >
                  <Save className="w-4 h-4" /> Save JSON
                </button>
                <button
                  onClick={() => {
                    setMoreMenuOpen(false);
                    fileInputRef.current?.click();
                  }}
                  className="px-2.5 py-2.5 rounded-lg hover:bg-slate-800 text-slate-200 flex items-center gap-2 text-left"
                >
                  <FolderOpen className="w-4 h-4" /> Load JSON
                </button>
                <button
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setShowSettingsModal(true);
                  }}
                  className="px-2.5 py-2.5 rounded-lg hover:bg-slate-800 text-slate-200 flex items-center gap-2 text-left"
                >
                  <Settings className="w-4 h-4" /> Custom Maps
                </button>
                <button
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setTopBarOpen(false);
                  }}
                  className="px-2.5 py-2.5 rounded-lg hover:bg-slate-800 text-slate-200 flex items-center gap-2 text-left"
                >
                  <ChevronUp className="w-4 h-4" /> Retract Top Bar
                </button>
                <div className="my-0.5 h-px bg-slate-800" />
                <button
                  onClick={() => {
                    setMoreMenuOpen(false);
                    resetBoard();
                  }}
                  className="px-2.5 py-2.5 rounded-lg hover:bg-rose-500/20 text-rose-300 flex items-center gap-2 text-left"
                >
                  <RotateCcw className="w-4 h-4" /> Reset Board
                </button>
              </div>
            </>
          )}
        </div>

        {/* Hide All HUD (Zen Draw Mode) */}
        <button
          onClick={() => setShowHUD(false)}
          title="Hide all tools for clean full-screen drawing"
          className="glass-panel hover:border-amber-500/50 rounded-xl p-2 text-slate-300 hover:text-amber-300 transition active:scale-95"
        >
          <EyeOff className="w-4 h-4" />
        </button>

        {/* Inspector Toggle */}
        <button
          onClick={() => setRightPanelOpen(!rightPanelOpen)}
          title={rightPanelOpen ? 'Collapse Inspector' : 'Open Zones / Teams / Layers'}
          className={`glass-panel rounded-xl p-2 transition active:scale-95 ${
            rightPanelOpen
              ? 'border-amber-500/60 text-amber-300'
              : 'hover:border-amber-500/50 text-slate-300 hover:text-amber-300'
          }`}
        >
          {rightPanelOpen ? (
            <PanelRightClose className="w-4 h-4" />
          ) : (
            <PanelRightOpen className="w-4 h-4" />
          )}
        </button>
      </div>
    </header>
  );
}
