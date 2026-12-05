import { useDebounceFn } from '@vueuse/core';
import { shallowRef, toRaw } from 'vue';
import type { OvaroDb } from '@/shared/storage/db';
import { removeDemoData } from './cleanup';
import { createWorkspace, newId } from './schema';
import type { Workspace } from './types';
import { createWorkspaceRepo, type WorkspaceListItem } from './workspaceRepo';
import { createWorkspaceHistory, useWorkspaceStore } from './workspaceStore';

export interface WorkspaceSession {
  store: ReturnType<typeof useWorkspaceStore>;
  history: ReturnType<typeof createWorkspaceHistory>;
  /** Saved workspaces, newest first (for the switcher). */
  list: ReturnType<typeof shallowRef<WorkspaceListItem[]>>;
  open(id: string): Promise<boolean>;
  /** Creates, saves and opens an empty workspace (I stay the same person). */
  create(name: string): Promise<string>;
  /** Saves an imported workspace (a backup) under a new id and opens it – existing ones are never overwritten. */
  importWorkspace(ws: Workspace): Promise<string>;
  remove(id: string): Promise<void>;
  /** Writes the open workspace now (autosave does it 400 ms after each change). */
  save(): Promise<void>;
  refreshList(): Promise<void>;
}

/**
 * Opens the last used workspace (or a new empty one on the very first start) and saves every change, 400 ms
 * after it happened. `lastId` is the settings value that remembers which one was open.
 */
export async function startWorkspace(db: OvaroDb, lastId: { get(): string | null; set(id: string): void }): Promise<WorkspaceSession> {
  const store = useWorkspaceStore();
  const history = createWorkspaceHistory(store);
  const repo = createWorkspaceRepo(db);
  const list = shallowRef<WorkspaceListItem[]>([]);

  const refreshList = async () => {
    list.value = await repo.list();
  };
  const save = async () => {
    await repo.save(toRaw(store.ws) as Workspace);
  };
  const show = (ws: Workspace) => {
    // demo data an early build put in goes (saved by the autosave below)
    removeDemoData(ws);
    store.ws = ws;
    history.clear();
    lastId.set(ws.id);
  };

  const session: WorkspaceSession = {
    store,
    history,
    list,
    async open(id) {
      if (id === store.ws.id) {
        return true;
      }
      await save();
      const loaded = await repo.load(id);
      if (!loaded.ok) {
        return false;
      }
      show(loaded.value);
      await refreshList();
      return true;
    },
    async create(name) {
      await save();
      const ws = createWorkspace(name, {
        name: store.ws.users[store.ws.meId]?.name ?? 'Me',
        email: store.ws.users[store.ws.meId]?.email ?? '',
      });
      await repo.save(ws);
      show(ws);
      await refreshList();
      return ws.id;
    },
    async importWorkspace(ws) {
      await save();
      const copy: Workspace = { ...ws, id: newId(), name: ws.name, meta: { ...ws.meta, source: { importer: 'backup' } } };
      await repo.save(copy);
      show(copy);
      await refreshList();
      return copy.id;
    },
    async remove(id) {
      await repo.remove(id);
      await refreshList();
      if (id === store.ws.id) {
        const next = list.value[0];
        const loaded = next ? await repo.load(next.id) : undefined;
        show(loaded?.ok ? loaded.value : createWorkspace('Ovaro'));
        await save();
        await refreshList();
      }
    },
    save,
    refreshList,
  };

  try {
    const id = lastId.get();
    const loaded = id ? await repo.load(id) : undefined;
    if (loaded?.ok) {
      show(loaded.value);
    } else {
      const first = (await repo.list())[0];
      const fallback = first ? await repo.load(first.id) : undefined;
      show(fallback?.ok ? fallback.value : createWorkspace('Ovaro'));
      await save();
    }
  } catch (error) {
    console.warn('[ovaro] workspace could not be loaded, starting empty', error);
    show(createWorkspace('Ovaro'));
  }
  await refreshList().catch(() => undefined);

  // Every change is an undoable command, so the history knows when the document changed (also undo, redo and a
  // newly opened one). A deep watch would walk the whole document on each change – far too slow for large ones.
  history.changed.on(
    useDebounceFn(() => void save().catch((error: unknown) => console.error('[ovaro] autosave failed', error)), 400, { maxWait: 3000 }),
  );
  return session;
}
