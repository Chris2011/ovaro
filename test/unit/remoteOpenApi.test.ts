import { describe, expect, it } from 'vitest';
import type { CommandInfo } from '@/plugins/builtin/remote-api/protocol';
import { openApi } from '@/plugins/builtin/remote-api/server/openapi';

const command = (info: Partial<CommandInfo> & { id: string }): CommandInfo => ({
  title: info.id,
  remote: true,
  readOnly: false,
  enabled: true,
  ...info,
});

describe('remote API description', () => {
  const bpm = { type: 'object', properties: { bpm: { type: 'number' } }, required: ['bpm'] };
  const spec = openApi(
    [
      command({ id: 'metronome-ui.setTempo', description: 'Sets the tempo', params: bpm }),
      command({ id: 'project.undo', enabled: false }),
      command({ id: 'library.add', remote: false }),
    ],
    'http://localhost:5173',
    '1.2.3',
  );

  it('is OpenAPI 3.1 with the server under /api and the app version', () => {
    expect(spec.openapi).toBe('3.1.0');
    expect(spec.info.version).toBe('1.2.3');
    expect(spec.servers).toEqual([{ url: 'http://localhost:5173/api' }]);
  });

  it('has the fixed endpoints and the resources', () => {
    expect(Object.keys(spec.paths)).toEqual(expect.arrayContaining(['/health', '/commands', '/workspace', '/projects', '/brief']));
  });

  it('lists each offered command with its parameters, tagged by its plugin', () => {
    const post = (spec.paths['/commands/metronome-ui.setTempo'] as { post: Record<string, unknown> }).post;
    expect(post).toMatchObject({ tags: ['metronome-ui'], operationId: 'metronome-ui.setTempo', summary: 'Sets the tempo' });
    expect(post.requestBody).toMatchObject({ content: { 'application/json': { schema: bpm } } });
    // without parameters there is no body; a disabled command says so
    const undo = (spec.paths['/commands/project.undo'] as { post: Record<string, unknown> }).post;
    expect(undo.requestBody).toBeUndefined();
    expect(undo.description).toMatch(/not available/i);
  });

  it('leaves out commands not offered remotely', () => {
    expect(spec.paths['/commands/library.add']).toBeUndefined();
  });
});
