import { Dexie } from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { CommandRegistry } from '@/commands/registry';
import { keptLinks, keptWorkspaces, registerLocalDataCommands } from '@/backend/localData';
import { createMemoryBackend } from '@/backend/memoryBackend';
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

  it('bring the links of sync plugins along, but no tokens – here and when uploaded to the server', async () => {
    const ws = { ...sampleWorkspace(), id: 'kept', name: 'Kept' };
    const db = new Dexie('ovaro');
    db.version(1).stores({ workspaces: 'id', pluginData: '[pluginId+key], pluginId' });
    await db.table('workspaces').put({ id: ws.id, data: JSON.parse(JSON.stringify(ws)) });
    await db.table('pluginData').bulkPut([
      { pluginId: 'asana-sync', key: 'links:kept', value: { projects: { p: '1' } } },
      { pluginId: 'asana-sync', key: 'links:other', value: { projects: { q: '2' } } },
      { pluginId: 'asana-sync', key: 'connection', value: { token: 'secret' } },
    ]);
    db.close();
    expect((await keptLinks()).map((r) => r.key).sort()).toEqual(['links:kept', 'links:other']);

    const backend = createMemoryBackend();
    const commands = new CommandRegistry();
    registerLocalDataCommands(commands, backend, async () => undefined);
    await commands.execute('data.uploadLocal');
    expect(await backend.pluginData.all('asana-sync')).toEqual({ 'links:kept': { projects: { p: '1' } } });
    // a workspace that is on the server already keeps the links it has there
    await backend.pluginData.set('asana-sync', 'links:kept', { projects: { p: 'newer' } });
    await commands.execute('data.uploadLocal');
    expect(await backend.pluginData.all('asana-sync')).toEqual({ 'links:kept': { projects: { p: 'newer' } } });
  });
});
