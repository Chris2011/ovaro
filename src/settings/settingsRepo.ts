import type { OvaroDb } from '@/shared/storage/db';

/** Key-value access to the `settings` table. */
export function createSettingsRepo(db: OvaroDb) {
  return {
    async get<T>(key: string, fallback: T): Promise<T> {
      const row = await db.settings.get(key);
      return row === undefined ? fallback : (row.value as T);
    },
    async set(key: string, value: unknown): Promise<void> {
      await db.settings.put({ key, value });
    },
    async all(): Promise<Record<string, unknown>> {
      const rows = await db.settings.toArray();
      return Object.fromEntries(rows.map((r) => [r.key, r.value]));
    },
  };
}
