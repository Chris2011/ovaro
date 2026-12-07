import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MERGED_INTO, mergedInto, moveStorage } from '@/plugin-host/mergedPlugins';
import { createMemoryBackend } from '@/backend/memoryBackend';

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
    const backend = createMemoryBackend();
    await backend.pluginData.set('portfolios', 'values', { a: 1 });
    await backend.pluginData.set('portfolios', 'kept', 'old');
    await backend.pluginData.set('goals', 'kept', 'new');
    await moveStorage(backend, 'portfolios', 'goals');
    expect(await backend.pluginData.all('portfolios')).toEqual({});
    expect(await backend.pluginData.all('goals')).toEqual({ kept: 'new', values: { a: 1 } });
  });
});
