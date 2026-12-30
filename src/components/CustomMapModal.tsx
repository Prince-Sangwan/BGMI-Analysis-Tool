import React, { useEffect, useState } from 'react';
import { Mountain, RotateCcw, Upload, X } from 'lucide-react';
import { MAP_REGISTRY } from '../data/mapRegistry';
import { useStudioStore } from '../store/useStudioStore';
import {
  deleteCustomMapRecord,
  loadCustomMapRecord,
  readFileAsDataUrl,
  saveCustomMapRecord,
} from '../utils/customMapStorage';
import {
  extractHeightDataFromImage,
  getOrCreateMapAssets,
  imageToCanvas,
  loadImageFromDataUrl,
  loadOfficialMapAssets,
  replaceCachedMapAssets,
  resetCachedMapAssets,
} from '../utils/proceduralMaps';

export function CustomMapModal() {
  const open = useStudioStore((s) => s.showSettingsModal);
  const mapId = useStudioStore((s) => s.mapId);
  const elevationScale = useStudioStore((s) => s.elevationScale);
  const setShowSettingsModal = useStudioStore((s) => s.setShowSettingsModal);
  const setElevationScale = useStudioStore((s) => s.setElevationScale);
  const bumpMapAssetVersion = useStudioStore((s) => s.bumpMapAssetVersion);
  const showToast = useStudioStore((s) => s.showToast);

  const [diffuseName, setDiffuseName] = useState<string>('');
  const [heightName, setHeightName] = useState<string>('');
  const [diffusePreview, setDiffusePreview] = useState<string>('');
  const [heightPreview, setHeightPreview] = useState<string>('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const assets = getOrCreateMapAssets(mapId);
    setDiffusePreview(assets.textureCanvas.toDataURL('image/png'));
    setHeightPreview(assets.heightmapCanvas.toDataURL('image/png'));
    loadCustomMapRecord(mapId).then((rec) => {
      setDiffuseName(
        rec?.diffuseName ??
          (assets.isCustomDiffuse
            ? 'Custom Diffuse'
            : assets.isOfficialDiffuse
            ? 'Official 8K / 4K Map'
            : 'Procedural Texture')
      );
      setHeightName(
        rec?.heightmapName ??
          (assets.isCustomHeightmap
            ? 'Custom Heightmap'
            : assets.isOfficialHeightmap
            ? 'Official Extracted Heightmap'
            : 'Procedural Heightmap')
      );
    });
  }, [open, mapId]);

  if (!open) return null;
  const mapDef = MAP_REGISTRY[mapId];

  const handleFileUpload = async (file: File, kind: 'diffuse' | 'heightmap') => {
    setBusy(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const img = await loadImageFromDataUrl(dataUrl);
      const assets = getOrCreateMapAssets(mapId);
      const existing = (await loadCustomMapRecord(mapId)) ?? {
        mapId,
        updatedAt: Date.now(),
      };

      if (kind === 'diffuse') {
        const texCanvas = imageToCanvas(img, 4096);
        replaceCachedMapAssets({
          ...assets,
          diffuseImage: img,
          textureCanvas: texCanvas,
          isCustomDiffuse: true,
          isOfficialDiffuse: false,
          version: assets.version + 1,
        });
        existing.diffuseDataUrl = dataUrl;
        existing.diffuseName = file.name;
        setDiffuseName(file.name);
        setDiffusePreview(texCanvas.toDataURL('image/png'));
      } else {
        const extracted = extractHeightDataFromImage(img);
        replaceCachedMapAssets({
          ...assets,
          heightmapCanvas: extracted.heightmapCanvas,
          heightData: extracted.heightData,
          waterMask: extracted.waterMask,
          seaLevel: extracted.seaLevel,
          isCustomHeightmap: true,
          isOfficialHeightmap: false,
          version: assets.version + 1,
        });
        existing.heightmapDataUrl = dataUrl;
        existing.heightmapName = file.name;
        setHeightName(file.name);
        setHeightPreview(extracted.heightmapCanvas.toDataURL('image/png'));
      }

      existing.updatedAt = Date.now();
      await saveCustomMapRecord(existing);
      bumpMapAssetVersion(mapId, {
        hasCustomDiffuse: Boolean(existing.diffuseDataUrl),
        hasCustomHeightmap: Boolean(existing.heightmapDataUrl),
        diffuseName: existing.diffuseName,
        heightmapName: existing.heightmapName,
        updatedAt: existing.updatedAt,
      });
      showToast(`Loaded custom ${kind} for ${mapDef.name}`);
    } catch {
      showToast(`Failed to load ${kind} image`);
    } finally {
      setBusy(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>, kind: 'diffuse' | 'heightmap') => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileUpload(file, kind);
  };

  const handleResetProcedural = async () => {
    setBusy(true);
    await deleteCustomMapRecord(mapId);
    resetCachedMapAssets(mapId);
    const restored = (await loadOfficialMapAssets(mapId)) ?? getOrCreateMapAssets(mapId);
    setDiffusePreview(restored.textureCanvas.toDataURL('image/png'));
    setHeightPreview(restored.heightmapCanvas.toDataURL('image/png'));
    setDiffuseName(restored.isOfficialDiffuse ? 'Official 8K / 4K Map' : 'Procedural Texture');
    setHeightName(restored.isOfficialHeightmap ? 'Official Extracted Heightmap' : 'Procedural Heightmap');
    bumpMapAssetVersion(mapId, {
      hasCustomDiffuse: false,
      hasCustomHeightmap: false,
    });
    showToast(`Reset ${mapDef.name} to official default assets`);
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="glass-panel rounded-2xl w-full max-w-2xl max-h-[90dvh] overflow-y-auto tactical-scroll border border-slate-700">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Mountain className="w-4 h-4 text-amber-400" />
              Custom Map & Heightmap Loader — {mapDef.name} ({mapDef.badge})
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Drop official 4K tactical map PNGs and grayscale elevation heightmaps. Saved locally in
              IndexedDB.
            </p>
          </div>
          <button
            onClick={() => setShowSettingsModal(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid sm:grid-cols-2 gap-4">
          {/* Diffuse Map Dropzone */}
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => handleDrop(e, 'diffuse')}
            className="group rounded-xl border-2 border-dashed border-slate-700 hover:border-amber-500/70 bg-slate-900/70 p-3 flex flex-col gap-2 cursor-pointer transition"
          >
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFileUpload(f, 'diffuse');
                e.target.value = '';
              }}
            />
            <div className="aspect-square rounded-lg overflow-hidden bg-[#0B0E14] border border-slate-800 relative">
              {diffusePreview && (
                <img src={diffusePreview} alt="Map Diffuse" className="w-full h-full object-cover" />
              )}
              <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center gap-1 transition">
                <Upload className="w-5 h-5 text-amber-400" />
                <span className="text-[11px] font-medium text-white">Drop or click to replace</span>
              </div>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-white">Tactical Map PNG</span>
              <span className="font-mono text-[10px] text-amber-400 truncate max-w-[140px]">
                {diffuseName}
              </span>
            </div>
          </label>

          {/* Grayscale Heightmap Dropzone */}
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => handleDrop(e, 'heightmap')}
            className="group rounded-xl border-2 border-dashed border-slate-700 hover:border-cyan-500/70 bg-slate-900/70 p-3 flex flex-col gap-2 cursor-pointer transition"
          >
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFileUpload(f, 'heightmap');
                e.target.value = '';
              }}
            />
            <div className="aspect-square rounded-lg overflow-hidden bg-[#0B0E14] border border-slate-800 relative">
              {heightPreview && (
                <img src={heightPreview} alt="Heightmap" className="w-full h-full object-cover" />
              )}
              <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center gap-1 transition">
                <Upload className="w-5 h-5 text-cyan-400" />
                <span className="text-[11px] font-medium text-white">Drop grayscale heightmap</span>
              </div>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-white">Grayscale Heightmap</span>
              <span className="font-mono text-[10px] text-cyan-300 truncate max-w-[140px]">
                {heightName}
              </span>
            </div>
          </label>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-800 flex items-center justify-between gap-4 flex-wrap bg-slate-950/50">
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-mono text-slate-400">3D ELEVATION</span>
            <input
              type="range"
              min={0.4}
              max={3.0}
              step={0.05}
              value={elevationScale}
              onChange={(e) => setElevationScale(Number(e.target.value))}
              className="w-32 tactical-slider"
            />
            <span className="text-xs font-mono text-amber-400 w-10">
              {elevationScale.toFixed(2)}×
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleResetProcedural}
              disabled={busy}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 flex items-center gap-1.5 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Procedural
            </button>
            <button
              onClick={() => setShowSettingsModal(false)}
              className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-bold text-[#0B0E14] transition"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
