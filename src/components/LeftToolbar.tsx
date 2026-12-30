import React, { useState } from 'react';
import {
  ArrowUpRight,
  Car,
  CloudFog,
  Eraser,
  Flame,
  Hand,
  Highlighter,
  MapPin,
  Minus,
  MoreHorizontal,
  MousePointer2,
  Mountain,
  Pen,
  Plane,
  Ruler,
  ShieldAlert,
  Sparkles,
  Trash2,
  Type,
  Users,
} from 'lucide-react';
import { ESPORTS_COLORS } from '../data/mapRegistry';
import { useStudioStore } from '../store/useStudioStore';
import { StampType, StrokeStyle, ToolId } from '../types/studio';

const STAMP_OPTIONS: Array<{ type: StampType; label: string; icon: React.ReactNode }> = [
  { type: 'vehicle', label: 'Vehicle Spawn', icon: <Car className="w-3.5 h-3.5" /> },
  { type: 'highground', label: 'High Ground / Ridge', icon: <Mountain className="w-3.5 h-3.5" /> },
  { type: 'danger', label: 'Danger / Chokepoint', icon: <ShieldAlert className="w-3.5 h-3.5" /> },
  { type: 'smoke', label: 'Smoke Wall', icon: <CloudFog className="w-3.5 h-3.5" /> },
  { type: 'nade', label: 'Utility / Nade Arc', icon: <Flame className="w-3.5 h-3.5" /> },
  { type: 'compound', label: 'Compound Pin', icon: <MapPin className="w-3.5 h-3.5" /> },
];

export function LeftToolbar() {
  const tool = useStudioStore((s) => s.tool);
  const eraserMode = useStudioStore((s) => s.eraserMode);
  const color = useStudioStore((s) => s.color);
  const strokeWidth = useStudioStore((s) => s.strokeWidth);
  const opacity = useStudioStore((s) => s.opacity);
  const strokeStyle = useStudioStore((s) => s.strokeStyle);
  const quickShapeEnabled = useStudioStore((s) => s.quickShapeEnabled);
  const autoArrowhead = useStudioStore((s) => s.autoArrowhead);
  const activeStampType = useStudioStore((s) => s.activeStampType);
  const selectedTeamSlot = useStudioStore((s) => s.selectedTeamSlot);
  const teamConfigs = useStudioStore((s) => s.teamConfigs);
  const teamMarkers = useStudioStore((s) => s.teamMarkers);
  const showCorridors = useStudioStore((s) => s.showCorridors);

  const setTool = useStudioStore((s) => s.setTool);
  const setEraserMode = useStudioStore((s) => s.setEraserMode);
  const setColor = useStudioStore((s) => s.setColor);
  const setStrokeWidth = useStudioStore((s) => s.setStrokeWidth);
  const setOpacity = useStudioStore((s) => s.setOpacity);
  const setStrokeStyle = useStudioStore((s) => s.setStrokeStyle);
  const setQuickShapeEnabled = useStudioStore((s) => s.setQuickShapeEnabled);
  const setAutoArrowhead = useStudioStore((s) => s.setAutoArrowhead);
  const setActiveStampType = useStudioStore((s) => s.setActiveStampType);
  const setSelectedTeamSlot = useStudioStore((s) => s.setSelectedTeamSlot);
  const setShowCorridors = useStudioStore((s) => s.setShowCorridors);
  const clearDrawingsLayer = useStudioStore((s) => s.clearDrawingsLayer);

  const [openPopover, setOpenPopover] = useState<'brush' | 'team' | 'stamp' | 'eraser' | null>(null);

  const tools: Array<{ id: ToolId; label: string; shortcut?: string; icon: React.ReactNode }> = [
    { id: 'select', label: 'Select / Transform', shortcut: 'V', icon: <MousePointer2 className="w-4 h-4" /> },
    { id: 'pan', label: 'Pan Map', shortcut: 'H / Space', icon: <Hand className="w-4 h-4" /> },
    { id: 'pen', label: 'Freehand Pen (Hold for QuickShape)', shortcut: 'P', icon: <Pen className="w-4 h-4" /> },
    { id: 'highlighter', label: 'Highlighter', icon: <Highlighter className="w-4 h-4" /> },
    { id: 'arrow', label: 'Arrow Tool', shortcut: 'A', icon: <ArrowUpRight className="w-4 h-4" /> },
    { id: 'text', label: 'Text Callout', shortcut: 'T', icon: <Type className="w-4 h-4" /> },
    { id: 'eraser', label: 'Eraser (Object / Stroke)', shortcut: 'E', icon: <Eraser className="w-4 h-4" /> },
    { id: 'plane', label: 'Plane Path & Drop Corridor', icon: <Plane className="w-4 h-4" /> },
    { id: 'ruler', label: 'Distance & Rotation Ruler', shortcut: 'M', icon: <Ruler className="w-4 h-4" /> },
    { id: 'team', label: 'Place Team Slot Marker', icon: <Users className="w-4 h-4" /> },
    { id: 'stamp', label: 'Tactical Icon Stamp', icon: <MapPin className="w-4 h-4" /> },
  ];

  const handleToolClick = (id: ToolId) => {
    setTool(id);
    if (id === 'team') setOpenPopover(openPopover === 'team' ? null : 'team');
    else if (id === 'stamp') setOpenPopover(openPopover === 'stamp' ? null : 'stamp');
    else if (id === 'eraser') setOpenPopover(openPopover === 'eraser' ? null : 'eraser');
    else if (id === 'pen' || id === 'highlighter' || id === 'arrow') setOpenPopover(null);
    else setOpenPopover(null);
  };

  const styles: Array<{ id: StrokeStyle; label: string; icon: React.ReactNode }> = [
    { id: 'solid', label: 'Solid', icon: <Minus className="w-3.5 h-3.5" /> },
    {
      id: 'dashed',
      label: 'Dashed',
      icon: (
        <span className="flex gap-0.5 items-center">
          <span className="w-1.5 h-0.5 bg-current rounded" />
          <span className="w-1.5 h-0.5 bg-current rounded" />
        </span>
      ),
    },
    { id: 'dotted', label: 'Dotted', icon: <MoreHorizontal className="w-3.5 h-3.5" /> },
    { id: 'highlighter', label: 'Glow', icon: <Highlighter className="w-3.5 h-3.5" /> },
  ];

  const activeTeam = teamConfigs.find((t) => t.slot === selectedTeamSlot) ?? teamConfigs[0];

  return (
    <aside className="fixed left-3 top-1/2 -translate-y-1/2 z-30 flex items-center gap-2 pointer-events-none">
      <div className="glass-panel rounded-2xl p-1.5 flex flex-col items-center gap-1 pointer-events-auto max-h-[84vh] overflow-y-auto tactical-scroll">
        {/* Main Tool Buttons */}
        {tools.map((t) => {
          const active = tool === t.id;
          return (
            <button
              key={t.id}
              onClick={() => handleToolClick(t.id)}
              title={t.shortcut ? `${t.label} (${t.shortcut})` : t.label}
              className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition ${
                active
                  ? 'bg-amber-500 text-[#0B0E14] shadow-[0_0_12px_rgba(245,158,11,0.45)]'
                  : 'text-slate-300 hover:bg-slate-800/90 hover:text-white'
              }`}
            >
              {t.icon}
              {t.id === 'pen' && quickShapeEnabled && (
                <span
                  title="QuickShape hold-to-snap ON"
                  className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-cyan-400 border-2 border-[#0B0E14]"
                />
              )}
              {t.id === 'team' && (
                <span
                  className="absolute -bottom-0.5 -right-0.5 text-[8px] font-black font-mono px-1 rounded bg-[#0B0E14] text-white border border-slate-700 leading-tight"
                  style={{ color: activeTeam.color }}
                >
                  {selectedTeamSlot}
                </span>
              )}
            </button>
          );
        })}

        <div className="w-6 h-px bg-slate-700/80 my-0.5" />

        {/* QuickShape Hold Toggle */}
        <button
          onClick={() => setQuickShapeEnabled(!quickShapeEnabled)}
          title={`Hold-to-Shape (QuickShape): ${quickShapeEnabled ? 'ON (450ms)' : 'OFF'}`}
          className={`w-9 h-8 rounded-xl flex items-center justify-center transition border ${
            quickShapeEnabled
              ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
              : 'text-slate-500 border-transparent hover:bg-slate-800 hover:text-slate-300'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
        </button>

        {/* Active Color Swatch + Brush Popover Trigger */}
        <button
          onClick={() => setOpenPopover(openPopover === 'brush' ? null : 'brush')}
          title="Brush Color, Size, Opacity & Line Style"
          className="w-9 h-9 rounded-xl flex flex-col items-center justify-center gap-0.5 hover:bg-slate-800 transition border border-slate-700/70"
        >
          <span
            className="w-5 h-5 rounded-full border-2 border-slate-900 shadow-inner"
            style={{ backgroundColor: color, boxShadow: `0 0 8px ${color}66` }}
          />
          <span className="text-[8px] font-mono text-slate-400 leading-none">{strokeWidth}px</span>
        </button>

        {/* Clear Drawings */}
        <button
          onClick={clearDrawingsLayer}
          title="Clear all drawings & tactical stamps"
          className="w-9 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:bg-rose-500/20 hover:text-rose-300 transition"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Contextual Popovers */}
      {openPopover === 'brush' && (
        <div className="glass-panel rounded-2xl p-3.5 w-60 pointer-events-auto flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-300">
              Brush & Ink
            </span>
            <button
              onClick={() => setOpenPopover(null)}
              className="text-[10px] text-slate-400 hover:text-white"
            >
              Close
            </button>
          </div>

          {/* 9 Quick Esports Colors + Custom Hex Picker */}
          <div className="grid grid-cols-5 gap-1.5">
            {ESPORTS_COLORS.map((c) => (
              <button
                key={c.hex}
                onClick={() => setColor(c.hex)}
                title={c.name}
                className={`h-7 rounded-lg transition border-2 ${
                  color.toLowerCase() === c.hex.toLowerCase()
                    ? 'border-white scale-105'
                    : 'border-transparent hover:scale-105'
                }`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
            <label
              title="Custom Hex Color"
              className="h-7 rounded-lg border border-dashed border-slate-500 flex items-center justify-center cursor-pointer overflow-hidden text-[9px] font-mono text-slate-300 hover:border-amber-400"
            >
              HEX
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="sr-only"
              />
            </label>
          </div>

          {/* Thickness */}
          <div>
            <div className="flex justify-between text-[10px] font-mono text-slate-400 mb-1">
              <span>THICKNESS</span>
              <span className="text-amber-400">{strokeWidth}px</span>
            </div>
            <input
              type="range"
              min={1}
              max={24}
              value={strokeWidth}
              onChange={(e) => setStrokeWidth(Number(e.target.value))}
              className="w-full tactical-slider"
            />
          </div>

          {/* Opacity */}
          <div>
            <div className="flex justify-between text-[10px] font-mono text-slate-400 mb-1">
              <span>OPACITY</span>
              <span className="text-cyan-300">{Math.round(opacity * 100)}%</span>
            </div>
            <input
              type="range"
              min={15}
              max={100}
              value={Math.round(opacity * 100)}
              onChange={(e) => setOpacity(Number(e.target.value) / 100)}
              className="w-full tactical-slider"
            />
          </div>

          {/* Line Style */}
          <div>
            <div className="text-[10px] font-mono text-slate-400 mb-1.5">LINE STYLE</div>
            <div className="grid grid-cols-4 gap-1">
              {styles.map((st) => (
                <button
                  key={st.id}
                  onClick={() => setStrokeStyle(st.id)}
                  title={st.label}
                  className={`py-1.5 rounded-lg flex flex-col items-center gap-0.5 text-[9px] border transition ${
                    strokeStyle === st.id
                      ? 'bg-amber-500/20 border-amber-500/60 text-amber-300'
                      : 'bg-slate-800/60 border-slate-700/60 text-slate-400 hover:text-white'
                  }`}
                >
                  {st.icon}
                  <span>{st.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* QuickShape options */}
          <div className="pt-2 border-t border-slate-800 flex flex-col gap-1.5">
            <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
              <span>Auto-Arrowhead on Lines</span>
              <input
                type="checkbox"
                checked={autoArrowhead}
                onChange={(e) => setAutoArrowhead(e.target.checked)}
                className="accent-cyan-400"
              />
            </label>
            <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
              <span>1000m/1500m Drop Corridor</span>
              <input
                type="checkbox"
                checked={showCorridors}
                onChange={(e) => setShowCorridors(e.target.checked)}
                className="accent-amber-400"
              />
            </label>
          </div>
        </div>
      )}

      {openPopover === 'eraser' && (
        <div className="glass-panel rounded-2xl p-3 w-48 pointer-events-auto flex flex-col gap-2">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-300">
            Eraser Mode
          </div>
          <button
            onClick={() => setEraserMode('object')}
            className={`px-2.5 py-2 rounded-lg text-left text-xs border transition ${
              eraserMode === 'object'
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                : 'bg-slate-800/50 border-slate-700/60 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <div className="font-semibold">Object Eraser</div>
            <div className="text-[10px] text-slate-400">Deletes whole shape or stroke</div>
          </button>
          <button
            onClick={() => setEraserMode('stroke')}
            className={`px-2.5 py-2 rounded-lg text-left text-xs border transition ${
              eraserMode === 'stroke'
                ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200'
                : 'bg-slate-800/50 border-slate-700/60 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <div className="font-semibold">Stroke Segment</div>
            <div className="text-[10px] text-slate-400">Splits freehand ink precisely</div>
          </button>
        </div>
      )}

      {openPopover === 'team' && (
        <div className="glass-panel rounded-2xl p-3 w-64 pointer-events-auto flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-300">
              Drag or Click Team Slot
            </span>
            <button
              onClick={() => setOpenPopover(null)}
              className="text-[10px] text-slate-400 hover:text-white"
            >
              ×
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {teamConfigs.map((tc) => {
              const selected = tc.slot === selectedTeamSlot;
              const count = teamMarkers.filter((m) => m.slot === tc.slot).length;
              const isFull = count >= 4;
              return (
                <button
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
                  onClick={() => {
                    setSelectedTeamSlot(tc.slot);
                    setTool('team');
                  }}
                  title={
                    isFull
                      ? `${tc.tag} (#${tc.slot}) — 4/4 full`
                      : `Drag ${tc.tag} P${count + 1} onto 2D/3D map or click to place`
                  }
                  className={`p-1.5 rounded-lg border flex flex-col items-center gap-0.5 transition ${
                    isFull
                      ? 'bg-slate-900/50 border-emerald-500/40 opacity-65 cursor-not-allowed'
                      : selected
                      ? 'bg-slate-800 border-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.3)] cursor-grab active:cursor-grabbing'
                      : 'bg-slate-900/70 border-slate-800 hover:border-slate-600 cursor-grab active:cursor-grabbing'
                  }`}
                >
                  <span
                    className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black text-[#0B0E14]"
                    style={{ backgroundColor: tc.color }}
                  >
                    {tc.slot}
                  </span>
                  <span className="text-[9px] font-mono text-slate-200 truncate max-w-full">
                    {tc.tag}
                  </span>
                  <span className="text-[8px] font-mono text-slate-400">{count}/4</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {openPopover === 'stamp' && (
        <div className="glass-panel rounded-2xl p-3 w-52 pointer-events-auto flex flex-col gap-1.5">
          <div className="flex items-center justify-between mb-0.5">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-300">
              Tactical Stamps
            </span>
            <button
              onClick={() => setOpenPopover(null)}
              className="text-[10px] text-slate-400 hover:text-white"
            >
              ×
            </button>
          </div>
          {STAMP_OPTIONS.map((opt) => (
            <button
              key={opt.type}
              onClick={() => {
                setActiveStampType(opt.type);
                setTool('stamp');
              }}
              className={`px-2.5 py-2 rounded-lg flex items-center gap-2 text-xs border transition ${
                activeStampType === opt.type
                  ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                  : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {opt.icon}
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
      )}
    </aside>
  );
}
