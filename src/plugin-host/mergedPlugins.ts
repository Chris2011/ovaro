import type { Backend } from '@/backend/backend';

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

/** Moves the plugin storage of `from` to `to` (a key `to` has already wins) – one time, the values of `from` go. */
export async function moveStorage(backend: Backend, from: string, to: string): Promise<void> {
  const old = await backend.pluginData.all(from);
  const keys = Object.keys(old);
  if (!keys.length) {
    return;
  }
  const have = await backend.pluginData.all(to);
  for (const key of keys) {
    if (!(key in have)) {
      await backend.pluginData.set(to, key, old[key]);
    }
    await backend.pluginData.delete(from, key);
  }
}
