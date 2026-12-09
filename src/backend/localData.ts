import { Dexie } from 'dexie';
import type { CommandRegistry } from '@/commands/registry';
import { toast } from '@/toast/toasts';
import { migrateWorkspace } from '@/workspace/schema';
import type { Workspace } from '@/workspace/types';
import type { Backend } from './backend';

/** The database where Ovaro kept everything in the browser before 0.4.0 (ADR-010). */
const LOCAL_DB = 'ovaro';

/** The rows of a table of that database (none when it is gone). */
async function localRows<T>(table: string): Promise<T[]> {
  if (!(await Dexie.exists(LOCAL_DB))) {
    return [];
  }
  const db = new Dexie(LOCAL_DB);
  try {
    await db.open();
    return db.tables.some((t) => t.name === table) ? ((await db.table(table).toArray()) as T[]) : [];
  } finally {
    db.close();
  }
}

/** The workspaces still in this browser. */
const localWorkspaces = async () => (await localRows<{ data: unknown }>('workspaces')).map((r) => r.data);

/**
 * What sync plugins kept about those workspaces: which task is which in the other app (`links:<workspace id>`). Without
 * it a project connected again would come in twice. Tokens are not among it: connecting again is the user's step.
 */
export const keptLinks = async () =>
  (await localRows<{ pluginId: string; key: string; value: unknown }>('pluginData')).filter((r) => r.key.startsWith('links:'));

/** The workspaces this browser still holds, migrated to the current schema (the local demo shows them, ADR-010). */
export async function keptWorkspaces(): Promise<Workspace[]> {
  return (await localWorkspaces()).flatMap((raw) => {
    const ws = migrateWorkspace(raw);
    return ws.ok ? [ws.value] : [];
  });
}

/**
 * Data from before the server (ADR-010): workspaces a browser still holds go to the server once the user says so –
 * each as a new workspace of this account. The copy in the browser is deleted only on a second, separate yes.
 */
export function registerLocalDataCommands(commands: CommandRegistry, backend: Backend, refresh: () => Promise<void>): void {
  commands.register({
    id: 'data.uploadLocal',
    title: 'sync.local.upload',
    category: 'app',
    remote: false,
    description: 'Uploads the workspaces this browser still holds from before Ovaro kept everything on the server.',
    run: async () => {
      const have = new Set((await backend.workspaces.list()).map((w) => w.id));
      const links = await keptLinks();
      let n = 0;
      for (const raw of await localWorkspaces()) {
        const ws = migrateWorkspace(raw);
        if (ws.ok && !have.has(ws.value.id)) {
          await backend.workspaces.create(ws.value);
          for (const row of links.filter((r) => r.key === `links:${ws.value.id}`)) {
            await backend.pluginData.set(row.pluginId, row.key, row.value);
          }
          n++;
        }
      }
      await refresh();
      toast({
        kind: 'success',
        text: 'sync.local.uploaded',
        params: { n },
        action: { label: 'sync.local.delete', run: () => commands.execute('data.deleteLocal') },
      });
      return n;
    },
  });
  commands.register({
    id: 'data.deleteLocal',
    title: 'sync.local.delete',
    palette: false,
    remote: false,
    description: 'Deletes the copy of the old browser database (after its workspaces are on the server).',
    run: async () => {
      await Dexie.delete(LOCAL_DB);
      toast({ kind: 'info', text: 'sync.local.deleted' });
    },
  });
}

/** At start: when this browser still holds workspaces, a note with "Upload to the server". */
export async function offerLocalData(commands: CommandRegistry): Promise<void> {
  const found = await localWorkspaces().catch(() => []);
  if (found.length) {
    toast({
      kind: 'info',
      text: 'sync.local.text',
      params: { n: found.length },
      timeoutMs: 60_000,
      action: { label: 'sync.local.upload', run: () => commands.execute('data.uploadLocal') },
    });
  }
}
