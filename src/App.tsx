import { useEffect, useRef } from 'react';
import { Eye } from 'lucide-react';
import { BottomTimeline } from './components/BottomTimeline';
import { Canvas2D, Canvas2DHandle } from './components/Canvas2D';
import { CustomMapModal } from './components/CustomMapModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { KeyboardShortcuts } from './components/KeyboardShortcuts';
import { LeftToolbar } from './components/LeftToolbar';
import { RightInspector } from './components/RightInspector';
import { Scene3D, Scene3DHandle } from './components/Scene3D';
import { TopBar } from './components/TopBar';
import { MAP_ORDER } from './data/mapRegistry';
import { useStudioStore } from './store/useStudioStore';
import { loadCustomMapRecord } from './utils/customMapStorage';
import {
  extractHeightDataFromImage,
  getOrCreateMapAssets,
  imageToCanvas,
  loadImageFromDataUrl,
  loadOfficialMapAssets,
  replaceCachedMapAssets,
} from './utils/proceduralMaps';

export default function App() {
  const viewMode = useStudioStore((s) => s.viewMode);
  const mapId = useStudioStore((s) => s.mapId);
  const toast = useStudioStore((s) => s.toast);
  const showHUD = useStudioStore((s) => s.showHUD);
  const setShowHUD = useStudioStore((s) => s.setShowHUD);
  const bumpMapAssetVersion = useStudioStore((s) => s.bumpMapAssetVersion);
  const showToast = useStudioStore((s) => s.showToast);

  const canvas2DRef = useRef<Canvas2DHandle>(null);
  const scene3DRef = useRef<Scene3DHandle>(null);

  // Hydrate any locally saved custom map PNGs / heightmaps from IndexedDB,
  // and load bundled official 4K/8K maps for maps without custom overrides.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const id of MAP_ORDER) {
        const rec = await loadCustomMapRecord(id);
        if (!rec || cancelled) continue;
        try {
          const base = getOrCreateMapAssets(id);
          let next = { ...base };
          if (rec.diffuseDataUrl) {
            const img = await loadImageFromDataUrl(rec.diffuseDataUrl);
            next.textureCanvas = imageToCanvas(img, 4096);
            next.diffuseImage = img;
            next.isCustomDiffuse = true;
            next.isOfficialDiffuse = false;
          }
          if (rec.heightmapDataUrl) {
            const img = await loadImageFromDataUrl(rec.heightmapDataUrl);
            const extracted = extractHeightDataFromImage(img);
            next.heightmapCanvas = extracted.heightmapCanvas;
            next.heightData = extracted.heightData;
            next.waterMask = extracted.waterMask;
            next.seaLevel = extracted.seaLevel;
            next.isCustomHeightmap = true;
            next.isOfficialHeightmap = false;
          }
          next.version += 1;
          replaceCachedMapAssets(next);
          if (!cancelled) {
            bumpMapAssetVersion(id, {
              hasCustomDiffuse: Boolean(rec.diffuseDataUrl),
              hasCustomHeightmap: Boolean(rec.heightmapDataUrl),
              diffuseName: rec.diffuseName,
              heightmapName: rec.heightmapName,
              updatedAt: rec.updatedAt,
            });
          }
        } catch {
          // fallback smoothly to official/procedural assets
        }
      }

      if (!cancelled) {
        const activeId = useStudioStore.getState().mapId;
        const loaded = await loadOfficialMapAssets(activeId);
        if (loaded && !cancelled) bumpMapAssetVersion(activeId);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [bumpMapAssetVersion]);

  // Lazy-load official 4K map + official heightmap whenever switching maps
  useEffect(() => {
    let cancelled = false;
    loadOfficialMapAssets(mapId).then((loaded) => {
      if (loaded && !cancelled) {
        bumpMapAssetVersion(mapId);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [mapId, bumpMapAssetVersion]);

  const handleExportPng = () => {
    const dataUrl =
      viewMode === '3d'
        ? scene3DRef.current?.exportPng()
        : canvas2DRef.current?.exportPng();
    if (!dataUrl) {
      showToast('Nothing to export right now');
      return;
    }
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `bgmi-${mapId}-${viewMode}-${new Date().toISOString().slice(0, 10)}.png`;
    a.click();
    showToast(`Exported clean ${viewMode.toUpperCase()} snapshot as PNG`);
  };

  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden bg-[#0B0E14] text-slate-100">
      <KeyboardShortcuts />

      {/* Main Full-Viewport Canvas Area (stacked top/bottom on phones, side-by-side on tablet/desktop) */}
      <main className={`w-full h-full flex ${viewMode === 'split' ? 'flex-col md:flex-row' : ''}`}>
        {(viewMode === '2d' || viewMode === 'split') && (
          <div
            className={`relative ${
              viewMode === 'split'
                ? 'w-full h-1/2 md:w-1/2 md:h-full border-b md:border-b-0 md:border-r border-slate-800'
                : 'w-full h-full'
            }`}
          >
            <Canvas2D ref={canvas2DRef} />
            {viewMode === 'split' && showHUD && (
              <div className="absolute top-16 left-3 md:left-16 pointer-events-none px-2 py-0.5 rounded bg-slate-900/80 border border-slate-700 text-[9px] md:text-[10px] font-mono text-amber-300">
                2D TACTICAL
              </div>
            )}
          </div>
        )}

        {(viewMode === '3d' || viewMode === 'split') && (
          <div
            className={`relative ${
              viewMode === 'split' ? 'w-full h-1/2 md:w-1/2 md:h-full' : 'w-full h-full'
            }`}
          >
            <ErrorBoundary fallbackTitle="3D Terrain Engine Unavailable">
              <Scene3D ref={scene3DRef} />
            </ErrorBoundary>
            {viewMode === 'split' && showHUD && (
              <div className="absolute top-2 md:top-16 left-3 pointer-events-none px-2 py-0.5 rounded bg-slate-900/80 border border-slate-700 text-[9px] md:text-[10px] font-mono text-cyan-300">
                3D TERRAIN
              </div>
            )}
          </div>
        )}
      </main>

      {/* Glassmorphic Retractable Floating HUDs */}
      {showHUD ? (
        <>
          <TopBar onExportPng={handleExportPng} />
          <LeftToolbar />
          <RightInspector />
          <BottomTimeline />
        </>
      ) : (
        <button
          onClick={() => setShowHUD(true)}
          title="Show all HUD toolbars"
          className="fixed safe-top safe-right z-50 glass-panel rounded-full px-3.5 py-2 flex items-center gap-2 text-xs font-semibold text-amber-300 border border-amber-500/50 shadow-[0_0_20px_rgba(245,158,11,0.3)] active:scale-95 transition"
        >
          <Eye className="w-4 h-4" />
          <span>Show Tools</span>
        </button>
      )}
      <CustomMapModal />

      {/* Transient Toast Notification */}
      {toast && (
        <div
          key={toast.id}
          className="fixed top-16 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] text-center pointer-events-none glass-panel rounded-full px-4 py-1.5 text-[11px] md:text-xs font-medium text-amber-200 border border-amber-500/40 shadow-[0_8px_24px_rgba(0,0,0,0.5)]"
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
