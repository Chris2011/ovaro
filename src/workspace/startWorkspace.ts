import { shallowRef, toRaw } from 'vue';
import type { Backend, Role, WorkspaceListItem } from '@/backend/backend';
import { toast } from '@/toast/toasts';
import { fileOf, takeFiles } from '@/files/embeddedFiles';
import { removeDemoData } from './cleanup';
import { createWorkspace, migrateWorkspace, newId } from './schema';
import { createServerSync, syncState } from './serverSync';
import type { Workspace } from './types';
import { createWorkspaceHistory, useWorkspaceStore } from './workspaceStore';

export interface WorkspaceSession {
  store: ReturnType<typeof useWorkspaceStore>;
  history: ReturnType<typeof createWorkspaceHistory>;
  /** The workspaces of this account, newest first (for the switcher). */
  list: ReturnType<typeof shallowRef<WorkspaceListItem[]>>;
  /** My role in the open workspace. */
  role: ReturnType<typeof shallowRef<Role>>;
  open(id: string): Promise<boolean>;
  /** Creates and opens an empty workspace (I stay the same person). */
  create(name: string): Promise<string>;
  /** Stores an imported workspace (a backup) under a new id and opens it – existing ones are never overwritten. */
  importWorkspace(ws: Workspace): Promise<string>;
  remove(id: string): Promise<void>;
  /** Sends what is still waiting to the server. */
  save(): Promise<void>;
  refreshList(): Promise<void>;
}

/**
 * Opens the last used workspace of the account (or a new empty one on the very first start) from the server and keeps
 * it in step with it (ADR-010): every change goes there as patches, changes of others come in live.
 * `lastId` is the settings value that remembers which one was open.
 */
export async function startWorkspace(backend: Backend, lastId: { get(): string | null; set(id: string): void }): Promise<WorkspaceSession> {
  const store = useWorkspaceStore();
  const history = createWorkspaceHistory(store);
  const list = shallowRef<WorkspaceListItem[]>([]);
  const role = shallowRef<Role>('admin');
  let sync: ReturnType<typeof createServerSync> | undefined;

  const refreshList = async () => {
    list.value = await backend.workspaces.list();
  };
  const load = async (id: string) => {
    const loaded = await backend.workspaces.load(id);
    const ws = migrateWorkspace(loaded.doc);
    return ws.ok ? { ws: ws.value, rev: loaded.rev, role: loaded.role } : undefined;
  };
  const show = (ws: Workspace, rev: number, myRole: Role) => {
    sync?.stop();
    removeDemoData(ws);
    store.ws = ws;
    role.value = myRole;
    history.clear();
    lastId.set(ws.id);
    const id = ws.id;
    sync = createServerSync(backend, id, rev, {
      applyRemote: (patches) => store.ws.id === id && history.applyRemote(patches),
      reload: async () => {
        const fresh = await load(id);
        if (fresh && store.ws.id === id) {
          history.applyRemote(
            Object.keys(fresh.ws)
              .filter((k) => k !== 'meId' && k !== 'id')
              .map((k) => ({ path: [k], before: undefined, after: (fresh.ws as unknown as Record<string, unknown>)[k] })),
          );
          sync?.reset(fresh.rev);
        }
      },
      onRefused: (n) => toast({ kind: 'info', text: 'sync.refused', params: { n } }),
    });
    sync.start();
  };
  /** Stores a new document on the server and opens it as the server has it (with task numbers). */
  const createAndOpen = async (ws: Workspace) => {
    await save();
    const doc = JSON.parse(JSON.stringify(ws)) as Workspace;
    // the files in a backup go to the file storage one by one, not all at once with the document
    const files = takeFiles(doc.attachments ?? {});
    await backend.workspaces.create(doc);
    for (const { id, url } of files) {
      const address = await backend.files.upload(ws.id, fileOf(url, doc.attachments[id]!.name)).catch(() => undefined);
      if (address) {
        await backend.workspaces.change(ws.id, [{ path: ['attachments', id, 'url'], before: undefined, after: address }], '');
      }
    }
    const stored = await load(ws.id);
    if (!stored) {
      throw new Error('the new workspace could not be loaded');
    }
    show(stored.ws, stored.rev, stored.role);
    await refreshList();
    return ws.id;
  };
  const me = () => ({
    name: store.ws.users[store.ws.meId]?.name || backend.account.name,
    email: backend.account.email,
  });
  const save = async () => {
    await sync?.flush();
  };

  history.committed.on((patches) => sync?.send(JSON.parse(JSON.stringify(patches))));
  // own changes waiting while the server cannot be reached: the browser asks before the page goes
  window.addEventListener('beforeunload', (e) => {
    if (sync?.pending && syncState.value === 'offline') {
      e.preventDefault();
    }
  });

  const session: WorkspaceSession = {
    store,
    history,
    list,
    role,
    async open(id) {
      if (id === store.ws.id) {
        return true;
      }
      await save();
      const loaded = await load(id).catch(() => undefined);
      if (!loaded) {
        return false;
      }
      show(loaded.ws, loaded.rev, loaded.role);
      await refreshList();
      return true;
    },
    create: (name) => createAndOpen(createWorkspace(name, me())),
    importWorkspace: (ws) =>
      createAndOpen({ ...(toRaw(ws) as Workspace), id: newId(), name: ws.name, meta: { ...ws.meta, source: { importer: 'backup' } } }),
    async remove(id) {
      await backend.workspaces.remove(id);
      await refreshList();
      if (id === store.ws.id) {
        const next = list.value[0];
        const loaded = next ? await load(next.id) : undefined;
        if (loaded) {
          show(loaded.ws, loaded.rev, loaded.role);
        } else {
          await createAndOpen(createWorkspace('Ovaro', me()));
        }
      }
    },
    save,
    refreshList,
  };

  await refreshList();
  const wanted = lastId.get();
  const first = (wanted && list.value.find((w) => w.id === wanted)) || list.value[0];
  const loaded = first ? await load(first.id).catch(() => undefined) : undefined;
  if (loaded) {
    show(loaded.ws, loaded.rev, loaded.role);
  } else {
    await createAndOpen(createWorkspace('Ovaro', { name: backend.account.name, email: backend.account.email }));
  }
  return session;
}
