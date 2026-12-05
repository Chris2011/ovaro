import type { OvaroDb } from '@/shared/storage/db';

export interface PluginStorage {
  get<T>(key: string, fallback: T): Promise<T>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

/** Each plugin gets its own key space in the `pluginData` table. */
export function createPluginStorage(db: OvaroDb, pluginId: string): PluginStorage {
  return {
    async get<T>(key: string, fallback: T): Promise<T> {
      const row = await db.pluginData.get([pluginId, key]);
      return row === undefined ? fallback : (row.value as T);
    },
    async set(key, value) {
      await db.pluginData.put({ pluginId, key, value });
    },
    async delete(key) {
      await db.pluginData.delete([pluginId, key]);
    },
    async keys() {
      const rows = await db.pluginData.where('pluginId').equals(pluginId).toArray();
      return rows.map((r) => r.key);
    },
  };
}
