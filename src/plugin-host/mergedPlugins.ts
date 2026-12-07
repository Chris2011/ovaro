import type { OvaroDb } from '@/shared/storage/db';

/**
 * Plugins that became part of another one (ADR-009, Ovaro 0.3.0): old id → the plugin that holds it now. An old
 * package someone installed keeps working until its holder is installed; then it goes, and its stored values move.
 */
export const MERGED_INTO: Readonly<Record<string, string>> = {
  'view-gantt': 'view-timeline',
  pomodoro: 'time-tracking',
  portfolios: 'goals',
  'view-workflow': 'forms',
  'format-ical': 'more-formats',
  'format-trello': 'more-formats',
  faq: 'guide',
  'format-csv': 'import-export',
  'format-json': 'import-export',
  'format-ovaro': 'import-export',
};

/** The old ids that `id` holds now. */
export const mergedInto = (id: string): string[] => Object.keys(MERGED_INTO).filter((old) => MERGED_INTO[old] === id);

/** Moves the plugin storage of `from` to `to` (a key `to` has already wins) – one time, the rows of `from` go. */
export async function moveStorage(db: OvaroDb, from: string, to: string): Promise<void> {
  const rows = await db.pluginData.where('pluginId').equals(from).toArray();
  if (!rows.length) {
    return;
  }
  await db.transaction('rw', db.pluginData, async () => {
    for (const row of rows) {
      if (!(await db.pluginData.get([to, row.key]))) {
        await db.pluginData.put({ ...row, pluginId: to });
      }
      await db.pluginData.delete([from, row.key]);
    }
  });
}
