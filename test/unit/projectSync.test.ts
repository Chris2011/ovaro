import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DomainEvent, PluginContext, Project, Result, Workspace } from '@/plugin-api';
import { isSynced, projectSources, projectSync, registerProjectSource, type ProjectSource } from '@/projects/projectSource';
import { createWorkspace } from '@/workspace/schema';
import { asanaSyncPlugin, status } from '../../plugins/asana-sync/src/index';
import { emptyLinks, type Conflict, type Links } from '../../plugins/asana-sync/src/types';

const project = (over: Partial<NonNullable<Project['source']>> | null = {}): Project =>
  ({ id: 'P', source: over ? { app: 'asana', label: 'Asana', id: '1', ...over } : undefined }) as Project;

afterEach(() => void projectSources.splice(0));

describe('what a project says about its sync', () => {
  const source = (over: Partial<ProjectSource> = {}) =>
    registerProjectSource({ id: 's', apps: ['asana'], to: '/s', connected: () => true, ...over });

  it('one made here says nothing; without a plugin nobody knows', () => {
    expect(projectSync(project(null))).toBeUndefined();
    expect(projectSync(project())).toMatchObject({ state: 'unknown', source: undefined });
    expect(projectSync(project({ paused: true }))?.state).toBe('off');
  });

  it('takes the answer of its plugin; an older plugin only knows connected or not', () => {
    source({ sync: () => ({ state: 'failed', error: 'No network' }) });
    expect(projectSync(project())).toMatchObject({ state: 'failed', error: 'No network' });
    projectSources.splice(0);
    source({ connected: () => false });
    expect([projectSync(project())?.state, projectSync(project({ paused: true }))?.state]).toEqual(['disconnected', 'off']);
  });

  it('counts as synced only while the sync is on, also when it hangs for a moment', () => {
    const states = ['on', 'failed', 'unknown', 'off', 'disconnected'] as const;
    const answers = states.map((state) => {
      projectSources.splice(0);
      source({ sync: () => ({ state }) });
      return isSynced(project());
    });
    expect(answers).toEqual([true, true, true, false, false]);
  });
});

/** The Asana plugin with a project that is linked, but whose sync nobody switched on – as after a restored backup. */
describe('Asana sync: connected or not', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    void asanaSyncPlugin.deactivate?.();
    status.value = { busy: false };
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  async function setup({ token = 'test', auto, more }: { token?: string; auto?: boolean; more?: Partial<Links> } = {}) {
    const calls: string[] = [];
    let answer = () => new Response(JSON.stringify({ data: [] }), { status: 200 });
    vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${String(url)}`);
      return answer();
    });
    const ws = createWorkspace('Test') as Workspace;
    const base = Object.values(ws.projects)[0]!;
    ws.sections.S = { id: 'S', projectId: 'P', name: 'To do', taskIds: ['T'] };
    ws.projects.P = { ...base, ...project(), kind: 'project', name: 'Restored', sectionIds: ['S'] };
    ws.tasks.T = { id: 'T', name: 'Task', memberships: [{ projectId: 'P', sectionId: 'S' }], subtaskIds: [], tagIds: [] } as never;
    const links: Links = { ...emptyLinks(), projects: { P: '1' }, syncedAt: { P: '2026-12-02T08:00:00Z' }, ...more };
    if (auto !== undefined) {
      links.auto.P = auto;
    }
    const stored = new Map<string, unknown>([
      ['connection', { token, workspaces: [], workspaceGid: 'W', livePush: true, withComments: false }],
      [`links:${ws.id}`, links],
    ]);
    const commands = new Map<string, (p: never) => unknown>();
    const execute = async (id: string, params?: unknown): Promise<Result<unknown>> => {
      try {
        return { ok: true, value: await commands.get(id)!(params as never) };
      } catch (error) {
        return { ok: false, error: error as never };
      }
    };
    let source: ProjectSource | undefined;
    let emit: (e: DomainEvent) => void = () => {};
    const nothing = () => ({ dispose: () => {} });
    const ctx = {
      i18n: { registerMessages: nothing, t: (key: string) => key },
      ui: new Proxy({}, { get: (_t, key) => (key === 'registerProjectSource' ? (s: ProjectSource) => (source = s) : nothing) }),
      help: { registerFaq: nothing },
      storage: {
        get: async (key: string, fallback: unknown) => structuredClone(stored.get(key) ?? fallback),
        set: async (key: string, value: unknown) => void stored.set(key, value),
      },
      workspace: {
        get: () => ws,
        on: (listener: typeof emit) => {
          emit = listener;
          return nothing();
        },
      },
      services: { get: (id: string) => (id === 'formats' ? { register: nothing } : { mutate: (fn: (w: Workspace) => unknown) => fn(ws) }) },
      commands: { register: (c: { id: string; run: (p: never) => unknown }) => void commands.set(c.id, c.run), execute },
    } as unknown as PluginContext;
    await asanaSyncPlugin.activate(ctx);
    const before = source!.sync!(ws.projects.P!).state;
    await vi.advanceTimersByTimeAsync(50);
    return {
      ws,
      calls,
      execute,
      before,
      state: () => source!.sync!(ws.projects.P!),
      turnOn: () => source!.turnOn!(ws.projects.P!),
      emit: (e: DomainEvent) => emit(e),
      answerWith: (next: typeof answer) => (answer = next),
    };
  }

  it('linked is not enough: a sync nobody switched on is off, and nothing goes out by itself', async () => {
    const { before, state, calls, emit } = await setup();
    expect(before).toBe('unknown');
    expect(state()).toEqual({ state: 'off', syncedAt: '2026-12-02T08:00:00Z' });
    emit({ type: 'task.updated', taskId: 'T', changes: ['name'] });
    await vi.advanceTimersByTimeAsync(4 * 60_000);
    expect(calls).toEqual([]);
  });

  it('without an account it is disconnected', async () => {
    expect((await setup({ token: '', auto: true })).state().state).toBe('disconnected');
  });

  it('syncs as soon as the workspace opens and says so when Asana refuses the token, for as long as it does', async () => {
    const { state, calls, answerWith, ws, turnOn } = await setup();
    answerWith(() => new Response('{"errors":[{"message":"Not Authorized"}]}', { status: 401 }));
    await turnOn();
    await vi.advanceTimersByTimeAsync(50);
    expect(ws.projects.P!.source!.paused).toBe(false);
    expect(calls.length).toBeGreaterThan(0);
    expect(state()).toMatchObject({ state: 'failed', error: 'errors.asana-sync.unauthorized' });

    const again = await setup({ auto: true });
    expect(again.calls.length).toBeGreaterThan(0);
  });

  it.each(['here', 'ignore'])('a task kept deleted here only (%s) stays in Asana, its subtasks too', async (keep) => {
    const values = { ...({} as Links['snapshots'][string]), fields: {}, remoteModifiedAt: '' };
    const conflict = { key: 'deleted', projectId: '', name: 'Gone', local: null, remote: null };
    const { execute, calls, answerWith } = await setup({
      more: {
        tasks: { G: '10', SUB: '11' },
        snapshots: { G: { ...values, name: 'Gone', parent: null }, SUB: { ...values, name: 'Sub', parent: '10' } },
        conflicts: { G: [{ ...conflict, localText: '—', remoteText: 'Gone', localAt: '', remoteAt: '' }] },
      },
    });
    const kept = async () => ((await execute('asana-sync.conflicts')) as { value: Conflict[] }).value.map((c) => [c.kept, c.ignored]);
    expect((await execute('asana-sync.resolve', { id: 'G', key: 'deleted', keep })).ok).toBe(true);
    expect([calls, await kept()]).toEqual([[], [[true, keep === 'ignore']]]);
    answerWith(
      () => new Response(JSON.stringify({ data: { gid: '11', name: 'Sub', memberships: [], parent: { gid: '10' } } }), { status: 200 }),
    );
    await execute('asana-sync.sync', { projectId: 'P' });
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.filter((c) => c.startsWith('DELETE'))).toEqual([]);
    // and deleted there too once the user says so
    await execute('asana-sync.resolve', { id: 'G', key: 'deleted', keep: 'ovaro' });
    expect(calls.filter((c) => c.startsWith('DELETE'))).toHaveLength(1);
    expect(await kept()).toEqual([]);
  });
});
