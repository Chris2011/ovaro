import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MERGED_INTO, mergedInto, moveStorage } from '@/plugin-host/mergedPlugins';
import { OvaroDb } from '@/shared/storage/db';

const exists = (id: string) => existsSync(`src/plugins/builtin/${id}`) || existsSync(`plugins/${id}`);

describe('merged plugins', () => {
  it('every old id is gone and every holder exists', () => {
    for (const [old, holder] of Object.entries(MERGED_INTO)) {
      expect(exists(old), old).toBe(false);
      expect(exists(holder), holder).toBe(true);
    }
  });

  it('lists what a plugin holds', () => {
    expect(mergedInto('more-formats').sort()).toEqual(['format-ical', 'format-trello']);
    expect(mergedInto('home')).toEqual([]);
  });

  it('moves stored values once; a value the holder has already wins', async () => {
    const db = new OvaroDb(`test-${Math.random()}`);
    await db.pluginData.bulkPut([
      { pluginId: 'portfolios', key: 'values', value: { a: 1 } },
      { pluginId: 'portfolios', key: 'kept', value: 'old' },
      { pluginId: 'goals', key: 'kept', value: 'new' },
    ]);
    await moveStorage(db, 'portfolios', 'goals');
    expect(await db.pluginData.where('pluginId').equals('portfolios').count()).toBe(0);
    expect((await db.pluginData.get(['goals', 'values']))?.value).toEqual({ a: 1 });
    expect((await db.pluginData.get(['goals', 'kept']))?.value).toBe('new');
  });
});
