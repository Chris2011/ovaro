import { describe, expect, it } from 'vitest';
import { dueSoonNotifications, notificationsFor } from '@/plugins/builtin/inbox/notifications';
import { createTaskEntity, createUser, createWorkspace } from '@/workspace/schema';
import type { Workspace } from '@/workspace/types';

/** Me plus two teammates and one task I created that Mara follows. */
function setup() {
  const ws: Workspace = createWorkspace('Test');
  const me = ws.meId;
  const mara = createUser('Mara', 'mara@example.com', 1);
  const jonas = createUser('Jonas', 'jonas@example.com', 2);
  ws.users[mara.id] = mara;
  ws.users[jonas.id] = jonas;
  const task = createTaskEntity('Draft', me, { followerIds: [me, mara.id] });
  ws.tasks[task.id] = task;
  return { ws, me, mara: mara.id, jonas: jonas.id, task };
}

describe('inbox notifications', () => {
  it('notifies the assignee, but not when I assign myself', () => {
    const { ws, me, mara, task } = setup();
    expect(notificationsFor(ws, { type: 'task.assigned', taskId: task.id, assigneeId: mara })).toEqual([
      { userId: mara, kind: 'assigned', target: { type: 'task', id: task.id }, actorId: me },
    ]);
    expect(notificationsFor(ws, { type: 'task.assigned', taskId: task.id, assigneeId: me })).toEqual([]);
  });

  it('notifies a task created with someone else as assignee', () => {
    const { ws, jonas, task } = setup();
    task.assigneeId = jonas;
    expect(notificationsFor(ws, { type: 'task.created', taskId: task.id }).map((n) => n.userId)).toEqual([jonas]);
  });

  it('comments go to the followers except the author; mentioned people get a mention instead', () => {
    const { ws, me, mara, jonas, task } = setup();
    task.followerIds.push(jonas);
    ws.stories.s1 = {
      id: 's1',
      target: { type: 'task', id: task.id },
      kind: 'comment',
      authorId: me,
      text: `Look @[Jonas](user:${jonas})`,
      createdAt: '',
      likes: [],
    };
    const drafts = notificationsFor(ws, { type: 'comment.added', storyId: 's1', taskId: task.id, mentions: [jonas] });
    expect(drafts.map((n) => [n.userId, n.kind])).toEqual([
      [jonas, 'mention'],
      [mara, 'comment'],
    ]);
    expect(drafts[0]!.text).toContain('Look');
  });

  it('comments on a message go to its author and recipients', () => {
    const { ws, me, mara, jonas } = setup();
    ws.messages.m1 = {
      id: 'm1',
      target: { type: 'project', id: 'p' },
      title: 'Hi',
      text: '',
      authorId: mara,
      recipientIds: [jonas, me],
      createdAt: '',
    };
    ws.stories.s2 = {
      id: 's2',
      target: { type: 'message', id: 'm1' },
      kind: 'comment',
      authorId: me,
      text: 'Thanks',
      createdAt: '',
      likes: [],
    };
    expect(notificationsFor(ws, { type: 'comment.added', storyId: 's2', mentions: [] }).map((n) => n.userId)).toEqual([mara, jonas]);
  });

  it('completion and approvals notify followers, never the actor; reopening notifies nobody', () => {
    const { ws, mara, task } = setup();
    expect(notificationsFor(ws, { type: 'task.completed', taskId: task.id, completed: true }).map((n) => n.userId)).toEqual([mara]);
    expect(notificationsFor(ws, { type: 'task.completed', taskId: task.id, completed: false })).toEqual([]);
    expect(notificationsFor(ws, { type: 'task.approval', taskId: task.id, status: 'approved' })).toMatchObject([
      { userId: mara, kind: 'approval', text: 'approved' },
    ]);
  });

  it('ignores events about things that are gone and unrelated events', () => {
    const { ws } = setup();
    expect(notificationsFor(ws, { type: 'task.assigned', taskId: 'gone', assigneeId: 'x' })).toEqual([]);
    expect(notificationsFor(ws, { type: 'comment.added', storyId: 'gone', mentions: [] })).toEqual([]);
    expect(notificationsFor(ws, { type: 'project.created', projectId: 'p' })).toEqual([]);
  });

  it('due soon: open assigned tasks due today or tomorrow, once per person, task and day', () => {
    const { ws, me, mara } = setup();
    const now = new Date(2026, 11, 1, 9);
    const add = (name: string, init: Partial<ReturnType<typeof createTaskEntity>>) => {
      const t = createTaskEntity(name, me, init);
      ws.tasks[t.id] = t;
      return t;
    };
    const today = add('today', { assigneeId: me, dueOn: '2026-12-01' });
    const tomorrow = add('tomorrow', { assigneeId: mara, dueOn: '2026-12-02' });
    add('later', { assigneeId: me, dueOn: '2026-12-05' });
    add('done', { assigneeId: me, dueOn: '2026-12-01', completed: true });
    add('nobody', { dueOn: '2026-12-01' });
    const drafts = dueSoonNotifications(ws, now);
    expect(drafts.map((n) => n.target.id).sort()).toEqual([today.id, tomorrow.id].sort());

    ws.notifications.n1 = { id: 'n1', ...drafts[0]!, createdAt: new Date(2026, 11, 1, 8).toISOString(), read: true, archived: false };
    expect(dueSoonNotifications(ws, now)).toHaveLength(1);
    expect(dueSoonNotifications(ws, new Date(2026, 11, 2, 9)).map((n) => n.target.id)).toEqual([tomorrow.id]);
  });
});
