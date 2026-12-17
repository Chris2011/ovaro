import { Dexie } from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { registerLocalDataCommands } from '@/backend/localData';
import { createMemoryBackend } from '@/backend/memoryBackend';
import { CommandRegistry } from '@/commands/registry';
import { sampleWorkspace } from '@/demo/sampleWorkspace';

/** The old browser database (before the server): its workspaces go to the server on request. */
describe('uploading what the browser kept', () => {
  afterEach(() => Dexie.delete('ovaro'));

  it('takes the workspaces with the links of sync plugins along, but no tokens and nothing broken', async () => {
    const ws = { ...sampleWorkspace(), id: 'kept', name: 'Kept' };
    const db = new Dexie('ovaro');
    db.version(1).stores({ workspaces: 'id', pluginData: '[pluginId+key], pluginId' });
    await db.table('workspaces').bulkPut([
      { id: ws.id, data: JSON.parse(JSON.stringify(ws)) },
      { id: 'broken', data: { nothing: true } },
    ]);
    await db.table('pluginData').bulkPut([
      { pluginId: 'asana-sync', key: 'links:kept', value: { projects: { p: '1' } } },
      { pluginId: 'asana-sync', key: 'links:other', value: { projects: { q: '2' } } },
      { pluginId: 'asana-sync', key: 'connection', value: { token: 'secret' } },
    ]);
    db.close();

    const backend = createMemoryBackend();
    const commands = new CommandRegistry();
    registerLocalDataCommands(commands, backend, async () => undefined);
    await commands.execute('data.uploadLocal');
    expect((await backend.workspaces.list()).map((w) => w.name)).toEqual(['Kept']);
    expect(await backend.pluginData.all('asana-sync')).toEqual({ 'links:kept': { projects: { p: '1' } } });
    // a workspace that is on the server already keeps the links it has there
    await backend.pluginData.set('asana-sync', 'links:kept', { projects: { p: 'newer' } });
    await commands.execute('data.uploadLocal');
    expect(await backend.pluginData.all('asana-sync')).toEqual({ 'links:kept': { projects: { p: 'newer' } } });
  });
});
