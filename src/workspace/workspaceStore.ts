import { defineStore } from 'pinia';
import { ref, shallowRef, toRaw } from 'vue';
import { History } from '@/commands/history';
import { createWorkspace } from './schema';
import type { Workspace } from './types';

/** The open workspace plus the undo state the UI shows. Only workspace commands change `ws`. */
export const useWorkspaceStore = defineStore('workspace', () => {
  const ws = ref<Workspace>(createWorkspace());
  const canUndo = shallowRef(false);
  const canRedo = shallowRef(false);
  const undoLabel = shallowRef<string>();
  const redoLabel = shallowRef<string>();
  return { ws, canUndo, canRedo, undoLabel, redoLabel };
});

export type WorkspaceStore = ReturnType<typeof useWorkspaceStore>;

/**
 * Undo history over the workspace (patches, see History); keeps the store's undo state in sync. Undo and redo write
 * into the reactive document, so only the views that show a changed value update.
 */
export function createWorkspaceHistory(store: WorkspaceStore): History<Workspace> {
  const history = new History<Workspace>(
    () => toRaw(store.ws) as Workspace,
    (w) => {
      store.ws = w;
    },
    100,
    // JSON, not structuredClone: a reactive proxy that slipped into the document would make structuredClone throw.
    (s) => JSON.parse(JSON.stringify(s)) as Workspace,
    () => store.ws,
  );
  history.changed.on(() => {
    store.canUndo = history.canUndo;
    store.canRedo = history.canRedo;
    store.undoLabel = history.undoLabel;
    store.redoLabel = history.redoLabel;
  });
  return history;
}
