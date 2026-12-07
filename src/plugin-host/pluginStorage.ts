import type { Backend } from '@/backend/backend';

export interface PluginStorage {
  get<T>(key: string, fallback: T): Promise<T>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

/** Each plugin gets its own key space on the server, per account (ADR-010); read once, then kept here. */
export function createPluginStorage(backend: Backend, pluginId: string): PluginStorage {
  let values: Promise<Record<string, unknown>> | undefined;
  const all = () => (values ??= backend.pluginData.all(pluginId));
  return {
    async get<T>(key: string, fallback: T): Promise<T> {
      const v = (await all())[key];
      return v === undefined ? fallback : (v as T);
    },
    async set(key, value) {
      const plain = JSON.parse(JSON.stringify(value ?? null)) as unknown;
      (await all())[key] = plain;
      await backend.pluginData.set(pluginId, key, plain);
    },
    async delete(key) {
      delete (await all())[key];
      await backend.pluginData.delete(pluginId, key);
    },
    async keys() {
      return Object.keys(await all());
    },
  };
}
