import { describe, expect, it } from 'vitest';
import { diffLines, diffValue, mergeConflict, mergeLists, mergeText, setLocal } from '../../plugins/asana-sync/src/merge';
import { emptyLinks } from '../../plugins/asana-sync/src/types';
import { createWorkspace } from '@/workspace/schema';

/** Merging a conflict of the sync instead of picking a side: text by line as git does, lists by what each side did. */
describe('merging a sync conflict', () => {
  it('takes the changes of both sides when they touch different lines', () => {
    const base = 'Buy\nmilk\nbread';
    expect(mergeText(base, 'Buy\nmilk (oat)\nbread', 'Buy\nmilk\nbread\neggs')).toEqual({
      text: 'Buy\nmilk (oat)\nbread\neggs',
      clean: true,
    });
    expect(mergeText('a\nb\nc\nd', 'a\nc\nd', 'a\nb\nc\nD')).toEqual({ text: 'a\nc\nD', clean: true });
    // next to each other, as in git: both stay
    expect(mergeText(base, 'Buy\nbread', 'Buy now\nmilk\nbread').clean).toBe(false);
  });

  it('keeps both versions of a line both changed, Ovaro first, and says so', () => {
    expect(mergeText('a\nb\nc', 'a\nB here\nc', 'a\nB there\nc')).toEqual({ text: 'a\nB here\nB there\nc', clean: false });
    expect(mergeText('', 'Mine', 'Theirs')).toEqual({ text: 'Mine\nTheirs', clean: false });
  });

  it('merges lists by what each side added or removed', () => {
    expect(mergeLists(['t1', 't2'], ['t1', 't2', 't3'], ['t2', 't4'])).toEqual(['t2', 't3', 't4']);
    expect(mergeLists(undefined, ['a'], ['b'])).toEqual(['a', 'b']);
  });

  it('offers a merge only where one can be made', () => {
    expect(mergeConflict('tags', ['x'], ['x', 'y'], [])).toEqual({ value: ['y'], clean: true });
    expect(mergeConflict('name', 'Old', 'Old!', 'New')).toEqual({ value: 'Old!\nNew', clean: false });
    expect(mergeConflict('completed', false, true, false)).toBeUndefined();
    expect(mergeConflict('field:F1', 'a', 'b', 'c')).toBeUndefined();
  });

  it('fills an empty single value from the other side, and lets the user choose when both have one', () => {
    expect(mergeConflict('section', 'S1', null, 'S3')).toEqual({ value: 'S3', clean: true });
    expect(mergeConflict('dueOn', null, '2026-12-01', null)).toEqual({ value: '2026-12-01', clean: true });
    expect(mergeConflict('assignee', 'U1', 'U2', 'U3')).toEqual({ value: 'U3', clean: false, choose: true });
  });

  it('shows each side as a list against the last sync: lines and entries added or removed', () => {
    expect(diffLines(['a', 'b', 'c'], ['a', 'B', 'c', 'd'])).toEqual([
      { text: 'a', mark: 'same' },
      { text: 'b', mark: 'removed' },
      { text: 'B', mark: 'added' },
      { text: 'c', mark: 'same' },
      { text: 'd', mark: 'added' },
    ]);
    const name = (v: unknown) => String(v).toUpperCase();
    expect(diffValue('tags', ['x', 'y'], ['y', 'z'], name)).toEqual([
      { text: 'Y', mark: 'same' },
      { text: 'Z', mark: 'added' },
      { text: 'X', mark: 'removed' },
    ]);
    expect(diffValue('section', 'S1', 'S2', name)).toEqual([
      { text: 'S1', mark: 'removed' },
      { text: 'S2', mark: 'added' },
    ]);
    expect(diffValue('section', null, 'S2', name)).toEqual([{ text: 'S2', mark: 'added' }]);
    // an order: what moved, and where new things are
    expect(diffValue('taskOrder', ['a', 'b', 'c'], ['c', 'a', 'b', 'd'], name).filter((l) => l.mark !== 'same')).toEqual([
      { text: 'C', mark: 'moved', from: 3, to: 1 },
      { text: 'D', mark: 'added', to: 4 },
    ]);
  });

  it('moves a task into the chosen section and sets dates and people; refuses what is not here', () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    const at = '2026-12-17T10:00:00.000Z';
    ws.sections = {
      s1: { id: 's1', projectId: 'p', name: 'To do', taskIds: ['t'] },
      s2: { id: 's2', projectId: 'p', name: 'Done', taskIds: [] },
    } as unknown as typeof ws.sections;
    links.sections = { s1: 'GS1', s2: 'GS2' };
    links.users = { [ws.meId]: 'GME' };
    ws.tasks.t = { id: 't', name: 'T', memberships: [{ projectId: 'p', sectionId: 's1' }] } as unknown as (typeof ws.tasks)[string];
    expect(setLocal(ws, links, 't', 'section', 'GS2', at)).toBe(true);
    expect(ws.sections.s1!.taskIds).toEqual([]);
    expect(ws.sections.s2!.taskIds).toEqual(['t']);
    expect(ws.tasks.t!.memberships).toEqual([{ projectId: 'p', sectionId: 's2' }]);
    expect(setLocal(ws, links, 't', 'dueOn', '2026-12-24', at)).toBe(true);
    expect(setLocal(ws, links, 't', 'assignee', 'GME', at)).toBe(true);
    expect(ws.tasks.t).toMatchObject({ dueOn: '2026-12-24', assigneeId: ws.meId });
    expect(setLocal(ws, links, 't', 'section', 'nowhere', at)).toBe(false);
    expect(setLocal(ws, links, 't', 'dueOn', 'tomorrow', at)).toBe(false);
    expect(setLocal(ws, links, 't', 'assignee', 'stranger', at)).toBe(false);
  });

  it('writes the merged value into the task here, gids turned into ids', () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    ws.tags = {
      a: { id: 'a', name: 'A', color: 'red' },
      b: { id: 'b', name: 'B', color: 'blue' },
    } as typeof ws.tags;
    links.tags = { a: 'GA', b: 'GB' };
    ws.tasks.t = {
      id: 't',
      name: 'Old',
      notes: '',
      tagIds: ['a'],
      followerIds: [],
      dependencyIds: [],
    } as unknown as (typeof ws.tasks)[string];
    setLocal(ws, links, 't', 'tags', ['GB', 'GA', 'unknown'], '2026-12-17T10:00:00.000Z');
    setLocal(ws, links, 't', 'name', 'New', '2026-12-17T10:00:00.000Z');
    expect(ws.tasks.t).toMatchObject({ name: 'New', tagIds: ['b', 'a'], modifiedAt: '2026-12-17T10:00:00.000Z' });
  });
});
