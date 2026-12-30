import { useEffect, useRef } from 'react';
import { useStudioStore } from '../store/useStudioStore';
import { ToolId } from '../types/studio';

export function KeyboardShortcuts() {
  const prevToolRef = useRef<ToolId | null>(null);

  useEffect(() => {
    const isTypingTarget = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      const store = useStudioStore.getState();

      // Undo / Redo
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) store.redo();
        else store.undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        store.redo();
        return;
      }

      // Tab: toggle 2D / 3D
      if (e.key === 'Tab') {
        e.preventDefault();
        store.setViewMode(store.viewMode === '2d' ? '3d' : '2d');
        return;
      }

      // Spacebar temporary Pan
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        if (store.tool !== 'pan') {
          prevToolRef.current = store.tool;
          store.setTool('pan');
        }
        return;
      }

      // Delete selected
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (store.selectedObjectId) {
          e.preventDefault();
          store.deleteSelected();
        }
        return;
      }

      // Escape: cancel deploy mode, clear selection, or close modal
      if (e.key === 'Escape') {
        store.setSelection(null, null);
        if (store.zoneDeployPhase !== null) store.setZoneDeployPhase(null);
        if (store.showSettingsModal) store.setShowSettingsModal(false);
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === 'v') store.setTool('select');
      else if (key === 'h') store.setTool('pan');
      else if (key === 'p') store.setTool('pen');
      else if (key === 'e') store.setTool('eraser');
      else if (key === 'm') store.setTool('ruler');
      else if (key === 'a') store.setTool('arrow');
      else if (key === 't') store.setTool('text');
      else if (key >= '1' && key <= '9') {
        store.setActivePhase(parseInt(key, 10));
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && prevToolRef.current) {
        useStudioStore.getState().setTool(prevToolRef.current);
        prevToolRef.current = null;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  return null;
}
