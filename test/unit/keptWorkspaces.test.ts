import { Dexie } from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { keptWorkspaces } from '@/backend/localData';
import { sampleWorkspace } from '@/demo/sampleWorkspace';

/** The old browser database (before the server): the local demo shows what it still holds. */
describe('kept browser workspaces', () => {
  afterEach(() => Dexie.delete('ovaro'));

  it('are none without the old database', async () => {
    expect(await keptWorkspaces()).toEqual([]);
  });

  it('come back migrated; a broken record is left out', async () => {
    const ws = { ...sampleWorkspace(), id: 'kept', name: 'Kept' };
    const db = new Dexie('ovaro');
    db.version(1).stores({ workspaces: 'id' });
    await db.table('workspaces').bulkPut([
      { id: ws.id, data: JSON.parse(JSON.stringify(ws)) },
      { id: 'broken', data: { nothing: true } },
    ]);
    db.close();
    const kept = await keptWorkspaces();
    expect(kept.map((w) => w.name)).toEqual(['Kept']);
    expect(Object.keys(kept[0]!.projects)).toEqual(Object.keys(ws.projects));
  });
});
