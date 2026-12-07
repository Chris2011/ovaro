import { describe, expect, it } from 'vitest';
import { searchWorkspace } from '@/workspace/queries';
import { createWorkspace } from '@/workspace/schema';
import { findTasks, mentionsOf, taskByNumber, taskLink, taskNumber } from '@/workspace/taskRefs';
import type { Task, Workspace } from '@/workspace/types';

const task = (ws: Workspace, id: string, name: string, number: number, notes = ''): Task => {
  const t = { id, name, number, notes, completed: false, memberships: [] } as unknown as Task;
  ws.tasks[id] = t;
  return t;
};

describe('task links', () => {
  it('writes #123 and a Markdown link that opens the task', () => {
    const t = { id: 't1', name: 'Fix [login]', number: 12 };
    expect(taskNumber(t)).toBe('#12');
    expect(taskNumber({})).toBe('');
    expect(taskLink(t)).toBe('[#12 Fix login](task:t1)');
  });

  it('finds tasks by the start of their number or by name; lists where a task is mentioned', () => {
    const ws = createWorkspace();
    const target = task(ws, 't1', 'Release notes', 12);
    task(ws, 't2', 'Write the blog post', 120, `See ${taskLink(target)} first`);
    task(ws, 't3', 'Other', 7);
    ws.stories.s1 = {
      id: 's1',
      target: { type: 'task', id: 't3' },
      kind: 'comment',
      authorId: ws.meId,
      text: `Waits for ${taskLink(target)}`,
      createdAt: '',
      likes: [],
    };
    expect(findTasks(ws, '12').map((t) => t.id)).toEqual(['t2', 't1']);
    expect(findTasks(ws, 'blog').map((t) => t.id)).toEqual(['t2']);
    expect(taskByNumber(ws, 7)?.id).toBe('t3');
    expect(
      mentionsOf(ws, 't1')
        .map((t) => t.id)
        .sort(),
    ).toEqual(['t2', 't3']);
    expect(searchWorkspace(ws, '#120')[0]?.id).toBe('t2');
  });
});
