import { useEffect } from 'react';
import { ChevronDown, ChevronUp, Eye, Lock, Pause, Play, Radio } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';

export function BottomTimeline() {
  const activePhase = useStudioStore((s) => s.activePhase);
  const safeZones = useStudioStore((s) => s.safeZones);
  const isSimulating = useStudioStore((s) => s.isSimulating);
  const simSpeed = useStudioStore((s) => s.simSpeed);
  const simProgress = useStudioStore((s) => s.simProgress);
  const zoneDisplay = useStudioStore((s) => s.zoneDisplay);
  const timelineOpen = useStudioStore((s) => s.timelineOpen);

  const setActivePhase = useStudioStore((s) => s.setActivePhase);
  const setIsSimulating = useStudioStore((s) => s.setIsSimulating);
  const setSimSpeed = useStudioStore((s) => s.setSimSpeed);
  const setSimProgress = useStudioStore((s) => s.setSimProgress);
  const updateZoneDisplay = useStudioStore((s) => s.updateZoneDisplay);
  const setTimelineOpen = useStudioStore((s) => s.setTimelineOpen);

  // Smooth shrink animation loop using requestAnimationFrame
  useEffect(() => {
    if (!isSimulating) return;
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      const st = useStudioStore.getState();
      if (!st.isSimulating) return;

      const step = (dt * st.simSpeed) / 3.5;
      const nextProgress = st.simProgress + step;

      if (nextProgress >= 1) {
        if (st.activePhase < 9) {
          st.setActivePhase(st.activePhase + 1);
          st.setSimProgress(0);
        } else {
          st.setSimProgress(0);
          st.setIsSimulating(false);
          return;
        }
      } else {
        st.setSimProgress(nextProgress);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isSimulating, setActivePhase, setIsSimulating, setSimProgress]);

  const togglePlay = () => {
    if (!isSimulating && activePhase >= 9) {
      setActivePhase(1);
      setSimProgress(0);
    }
    setIsSimulating(!isSimulating);
  };

  const cycleSpeed = () => {
    setSimSpeed(simSpeed === 1 ? 2 : simSpeed === 2 ? 4 : 1);
  };

  const activeLocked = Boolean(safeZones[activePhase - 1]?.locked);

  // Retracted compact pill
  if (!timelineOpen) {
    return (
      <footer className="fixed safe-bottom safe-right md:right-auto md:left-1/2 md:-translate-x-1/2 z-30 flex items-center gap-1.5">
        <button
          onClick={() => setTimelineOpen(true)}
          title="Expand Circle 1–9 Timeline"
          className="glass-panel rounded-full px-3 py-2 flex items-center gap-1.5 font-mono text-[11px] font-bold text-white border border-slate-700/90 shadow-[0_8px_24px_rgba(0,0,0,0.5)] active:scale-95 transition"
        >
          <span className="w-2 h-2 rounded-full bg-cyan-400" />
          <span>C{activePhase}</span>
          {activeLocked && <Lock className="w-3 h-3 text-amber-400" />}
          <ChevronUp className="w-3.5 h-3.5 text-amber-400" />
        </button>
      </footer>
    );
  }

  return (
    <footer className="fixed safe-bottom left-1/2 -translate-x-1/2 z-30 max-w-[96vw] pointer-events-auto">
      <div className="glass-panel rounded-2xl px-2.5 md:px-3 py-1.5 md:py-2 flex items-center gap-2 overflow-x-auto no-scrollbar whitespace-nowrap">
        {/* Play/Pause & Speed */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={togglePlay}
            title={isSimulating ? 'Pause shrink simulation' : 'Play shrink simulation'}
            className={`w-8 h-8 rounded-xl flex items-center justify-center transition active:scale-95 ${
              isSimulating
                ? 'bg-cyan-500 text-[#0B0E14] shadow-[0_0_12px_rgba(6,182,212,0.5)]'
                : 'bg-amber-500 text-[#0B0E14] shadow-[0_0_12px_rgba(245,158,11,0.4)] hover:bg-amber-400'
            }`}
          >
            {isSimulating ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>
          <button
            onClick={cycleSpeed}
            title="Simulation speed"
            className="px-2 h-8 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 font-mono text-[10px] font-bold text-slate-200 transition"
          >
            {simSpeed}×
          </button>
        </div>

        <span className="h-5 w-px bg-slate-700/80 shrink-0" />

        {/* Circle 1–9 Pills */}
        <div className="flex items-center gap-1 shrink-0">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((phase) => {
            const active = activePhase === phase;
            const passed = phase < activePhase;
            const isLocked = Boolean(safeZones[phase - 1]?.locked);
            return (
              <button
                key={phase}
                onClick={() => setActivePhase(phase)}
                title={`Jump to Circle ${phase} (Key ${phase})${isLocked ? ' — Fixed/Locked' : ''}`}
                className={`relative px-2.5 h-8 rounded-lg font-mono text-[11px] font-bold transition overflow-hidden border active:scale-95 ${
                  active
                    ? phase === 9
                      ? 'bg-rose-500/25 border-rose-400 text-rose-200 shadow-[0_0_10px_rgba(244,63,94,0.35)]'
                      : 'bg-blue-500/25 border-cyan-400 text-white shadow-[0_0_10px_rgba(0,229,255,0.35)]'
                    : isLocked
                    ? 'bg-amber-500/15 border-amber-500/60 text-amber-200'
                    : passed
                    ? 'bg-slate-800/40 border-slate-800 text-slate-500 hover:text-slate-300'
                    : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
                }`}
              >
                {active && simProgress > 0 && (
                  <span
                    className="absolute inset-y-0 left-0 bg-cyan-400/25 pointer-events-none"
                    style={{ width: `${Math.round(simProgress * 100)}%` }}
                  />
                )}
                <span className="relative flex items-center gap-0.5">
                  C{phase}
                  {isLocked && <Lock className="w-2.5 h-2.5 text-amber-400" />}
                </span>
              </button>
            );
          })}
        </div>

        <span className="h-5 w-px bg-slate-700/80 shrink-0" />

        {/* Visibility Toggles */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() =>
              updateZoneDisplay({
                showAllCircles: true,
                activeAndNextOnly: false,
              })
            }
            className={`px-2 py-1.5 rounded-lg text-[10px] font-medium flex items-center gap-1 border transition ${
              zoneDisplay.showAllCircles && !zoneDisplay.activeAndNextOnly
                ? 'bg-slate-700/80 border-slate-500 text-white'
                : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <Eye className="w-3 h-3" />
            All
          </button>
          <button
            onClick={() =>
              updateZoneDisplay({
                activeAndNextOnly: true,
                showAllCircles: false,
              })
            }
            className={`px-2 py-1.5 rounded-lg text-[10px] font-medium flex items-center gap-1 border transition ${
              zoneDisplay.activeAndNextOnly
                ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200'
                : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <Radio className="w-3 h-3" />
            Active+Next
          </button>
          <button
            onClick={() => updateZoneDisplay({ showBlueZoneTint: !zoneDisplay.showBlueZoneTint })}
            className={`px-2 py-1.5 rounded-lg text-[10px] font-medium border transition ${
              zoneDisplay.showBlueZoneTint
                ? 'bg-blue-500/25 border-blue-400/60 text-blue-200'
                : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            Blue Tint
          </button>
        </div>

        {/* Retract Timeline Button */}
        <button
          onClick={() => setTimelineOpen(false)}
          title="Retract timeline bar"
          className="shrink-0 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-800 hover:text-amber-300 border border-slate-800 transition ml-0.5"
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </div>
    </footer>
  );
}
