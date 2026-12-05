import { describe, expect, it, vi } from 'vitest';
import { History } from '@/commands/history';
import { CommandRegistry } from '@/commands/registry';
import { formatKeybinding, matches, parseKeybinding } from '@/commands/keybindings';

function setup() {
  let state = { items: [] as string[] };
  const history = new History(
    () => state,
    (s) => (state = s),
  );
  const commands = new CommandRegistry((label, fn, silent) => history.transact(label, fn, silent));
  commands.register({
    id: 'list.add',
    title: 'Add',
    undoable: true,
    run: (p: { item: string }) => {
      state.items.push(p.item);
    },
  });
  return {
    commands,
    history,
    get state() {
      return state;
    },
  };
}

describe('CommandRegistry', () => {
  it('runs commands and returns a result', async () => {
    const s = setup();
    const r = await s.commands.execute('list.add', { item: 'a' });
    expect(r.ok).toBe(true);
    expect(s.state.items).toEqual(['a']);
  });

  it('reports unknown and disabled commands as values, never throws', async () => {
    const s = setup();
    s.commands.register({ id: 'x.off', title: 'Off', when: () => false, run: () => 1 });
    const unknown = await s.commands.execute('nope.nope');
    const off = await s.commands.execute('x.off');
    expect(unknown.ok || unknown.error.code).toBe('command.unknown');
    expect(off.ok || off.error.code).toBe('command.disabled');
  });

  it('wraps thrown errors and rolls back undoable changes', async () => {
    const s = setup();
    s.commands.register({
      id: 'list.broken',
      title: 'Broken',
      undoable: true,
      run: () => {
        s.state.items.push('half');
        throw new Error('boom');
      },
    });
    const r = await s.commands.execute('list.broken');
    expect(r.ok).toBe(false);
    expect(s.state.items).toEqual([]);
    expect(s.history.canUndo).toBe(false);
  });

  it('a silent command is saved but leaves no undo step; Undo undoes the step of the user', async () => {
    const s = setup();
    s.commands.register({
      id: 'list.system',
      title: 'System',
      undoable: 'silent',
      run: () => {
        s.state.items.push('notice');
      },
    });
    const saved = vi.fn();
    s.history.changed.on(saved);
    await s.commands.execute('list.add', { item: 'mine' });
    await s.commands.execute('list.system');
    expect(saved).toHaveBeenCalledTimes(2);
    expect(s.history.undoLabel).toBe('Add');
    s.history.undo();
    expect(s.state.items).toEqual([]);
    expect(s.history.canUndo).toBe(false);
  });

  it('rejects duplicate and malformed ids', () => {
    const s = setup();
    expect(() => s.commands.register({ id: 'list.add', title: '', run: () => 0 })).toThrow(/already/);
    expect(() => s.commands.register({ id: 'nodot', title: '', run: () => 0 })).toThrow(/Invalid/);
  });

  it('unregisters through the returned disposable', () => {
    const s = setup();
    const d = s.commands.register({ id: 'tmp.cmd', title: '', run: () => 0 });
    expect(s.commands.has('tmp.cmd')).toBe(true);
    d.dispose();
    expect(s.commands.has('tmp.cmd')).toBe(false);
  });

  it('notifies listeners after execution', async () => {
    const s = setup();
    const spy = vi.fn();
    s.commands.onDidExecute.on(spy);
    await s.commands.execute('list.add', { item: 'b' });
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ id: 'list.add' }));
  });
});

describe('History', () => {
  it('undoes and redoes command steps', async () => {
    const s = setup();
    await s.commands.execute('list.add', { item: 'a' });
    await s.commands.execute('list.add', { item: 'b' });
    expect(s.history.undoLabel).toBe('Add');
    s.history.undo();
    expect(s.state.items).toEqual(['a']);
    s.history.redo();
    expect(s.state.items).toEqual(['a', 'b']);
  });

  it('a new step clears the redo stack', async () => {
    const s = setup();
    await s.commands.execute('list.add', { item: 'a' });
    s.history.undo();
    await s.commands.execute('list.add', { item: 'c' });
    expect(s.history.canRedo).toBe(false);
  });

  it('skips transactions that change nothing and merges nested ones', async () => {
    const s = setup();
    await s.history.transact('noop', () => undefined);
    expect(s.history.canUndo).toBe(false);
    await s.history.transact('outer', async () => {
      await s.commands.execute('list.add', { item: 'x' });
      await s.commands.execute('list.add', { item: 'y' });
    });
    s.history.undo();
    expect(s.state.items).toEqual([]);
  });

  it('keeps at most `limit` steps', async () => {
    let n = { v: 0 };
    const h = new History(
      () => n,
      (s) => (n = s),
      3,
    );
    for (let i = 0; i < 5; i++) {
      await h.transact('inc', () => void n.v++);
    }
    let undone = 0;
    while (h.undo()) {
      undone++;
    }
    expect(undone).toBe(3);
    expect(n.v).toBe(2);
  });
});

describe('keybindings', () => {
  const ev = (key: string, mods: Partial<Record<'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey', boolean>> = {}) => ({
    key,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    metaKey: false,
    ...mods,
  });

  it('maps Mod to Ctrl or Cmd', () => {
    expect(parseKeybinding('Mod+Z', false)).toMatchObject({ key: 'z', ctrl: true, meta: false });
    expect(parseKeybinding('Mod+Z', true)).toMatchObject({ key: 'z', ctrl: false, meta: true });
  });

  it('matches exact modifier sets only', () => {
    const chord = parseKeybinding('Mod+Shift+P', false);
    expect(matches(ev('P', { ctrlKey: true, shiftKey: true }), chord)).toBe(true);
    expect(matches(ev('p', { ctrlKey: true }), chord)).toBe(false);
  });

  it('formats for the platform', () => {
    expect(formatKeybinding('Mod+Shift+P', false)).toBe('Ctrl+Shift+P');
    expect(formatKeybinding('Mod+Shift+P', true)).toBe('⇧⌘P');
  });
});
