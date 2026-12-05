import { describe, expect, it } from 'vitest';
import { reactive, watchEffect } from 'vue';
import { History } from '@/commands/history';
import { applyPatches, diff } from '@/commands/patches';

const copy = <V>(v: V): V => JSON.parse(JSON.stringify(v)) as V;

describe('patch undo', () => {
  it('diffs key by key, arrays as one value, and applies both ways', () => {
    const a = { tasks: { t1: { name: 'A', tags: ['x'] }, t2: { name: 'B' } }, order: ['t1', 't2'] };
    const b = { tasks: { t1: { name: 'A2', tags: ['x'] }, t3: { name: 'C' } }, order: ['t2', 't1', 't3'] };
    const patches = diff(a, b);
    expect(patches.map((p) => p.path.join('.'))).toEqual(['tasks.t1.name', 'tasks.t2', 'tasks.t3', 'order']);
    const state = copy(a);
    applyPatches(state, patches, 'after', copy);
    expect(state).toEqual(b);
    applyPatches(state, patches, 'before', copy);
    expect(state).toEqual(a);
  });

  it('undo keeps what changed elsewhere since (a silent change of the system)', async () => {
    let state = { tasks: { t1: { name: 'A' } } as Record<string, { name: string }>, notes: [] as string[] };
    const history = new History(
      () => state,
      (s) => (state = s),
      100,
      copy,
    );
    await history.transact('Rename', () => {
      state.tasks.t1!.name = 'B';
    });
    await history.transact('Notify', () => void state.notes.push('due soon'), true);
    history.undo();
    expect(state).toEqual({ tasks: { t1: { name: 'A' } }, notes: ['due soon'] });
    history.redo();
    expect(state.tasks.t1!.name).toBe('B');
  });

  it('writes into the reactive state, so a view of the changed value updates', async () => {
    const store = reactive({ ws: { tasks: { t1: { name: 'A' } } } });
    const history = new History(
      () => JSON.parse(JSON.stringify(store.ws)) as typeof store.ws,
      (s) => (store.ws = s),
      100,
      copy,
      () => store.ws,
    );
    const task = store.ws.tasks.t1;
    const seen: string[] = [];
    watchEffect(() => seen.push(task.name), { flush: 'sync' });
    await history.transact('Rename', () => {
      store.ws.tasks.t1.name = 'B';
    });
    history.undo();
    // the same task object changed in place (a child view holding it updates too)
    expect(store.ws.tasks.t1).toBe(task);
    expect(seen).toEqual(['A', 'B', 'A']);
  });
});

describe('sync hooks of the history', () => {
  it('reports own changes and undo as patches, takes remote ones without a step, after a running command', async () => {
    let state = { a: 1, b: 1 };
    const history = new History(
      () => state,
      (s) => (state = s),
      100,
      copy,
    );
    const sent: unknown[] = [];
    history.committed.on((p) => sent.push(p.map((x) => [x.path.join('.'), x.after])));
    await history.transact('Set a', async () => {
      state.a = 2;
      // a remote change arriving while the command runs waits for it
      history.applyRemote([{ path: ['b'], before: 1, after: 5 }]);
      expect(state.b).toBe(1);
      await Promise.resolve();
    });
    expect(state).toEqual({ a: 2, b: 5 });
    history.undo();
    expect(state).toEqual({ a: 1, b: 5 });
    expect(sent).toEqual([[['a', 2]], [['a', 1]]]);
    expect(history.canUndo).toBe(false);
  });
});
