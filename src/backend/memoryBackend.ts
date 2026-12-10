import { applyChange, highestNumber, numberTasks } from '../../server/workspaceDoc';
import type { Account, Backend } from './backend';

/**
 * The backend in memory: the demo on the web and the unit tests (ADR-010). It applies changes like the server – task
 * numbers included – and forgets everything when the page goes.
 */
export function createMemoryBackend(account: Account = { id: 'me', email: 'me@example.com', name: 'Me' }): Backend {
  const settings = new Map<string, unknown>();
  const pluginData = new Map<string, Map<string, unknown>>();
  const docs = new Map<string, { doc: Record<string, unknown>; rev: number; counter: number; updatedAt: string }>();
  const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  const need = (id: string) => {
    const found = docs.get(id);
    if (!found) {
      throw new Error(`unknown workspace ${id}`);
    }
    return found;
  };
  const dataOf = (pluginId: string) => pluginData.get(pluginId) ?? pluginData.set(pluginId, new Map()).get(pluginId)!;
  return {
    account,
    settings: {
      all: async () => Object.fromEntries(settings),
      set: async (key, value) => void settings.set(key, copy(value)),
    },
    pluginData: {
      all: async (pluginId) => Object.fromEntries(dataOf(pluginId)),
      set: async (pluginId, key, value) => void dataOf(pluginId).set(key, copy(value)),
      delete: async (pluginId, key) => void dataOf(pluginId).delete(key),
    },
    workspaces: {
      list: async () =>
        [...docs.entries()]
          .map(([id, w]) => ({ id, name: String(w.doc.name ?? ''), updatedAt: w.updatedAt }))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      load: async (id) => {
        const w = need(id);
        return { doc: copy(w.doc), rev: w.rev, role: 'admin' };
      },
      create: async (doc) => {
        const data = copy(doc) as unknown as Record<string, unknown>;
        const tasks = (data.tasks ?? {}) as Record<string, unknown>;
        const counter = numberTasks(tasks, highestNumber(tasks));
        docs.set(doc.id, { doc: data, rev: 0, counter, updatedAt: new Date().toISOString() });
        return { id: doc.id, rev: 0 };
      },
      remove: async (id) => void docs.delete(id),
      change: async (id, patches) => {
        const w = need(id);
        const result = applyChange(w.doc, copy(patches), 'admin', () => ++w.counter);
        if (result.accepted.length) {
          w.rev += 1;
          w.updatedAt = new Date().toISOString();
        }
        return { rev: w.rev, refused: result.refused, amended: result.amended };
      },
      listen: (_id, _since, _connection, listener) => {
        listener.state('online');
        return () => undefined;
      },
    },
    files: { upload: async (_workspaceId, file) => URL.createObjectURL(file) },
    signOut: async () => undefined,
  };
}
