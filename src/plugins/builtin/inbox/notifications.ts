import { dates, type DomainEvent, type Id, type Notification, type Ref, type Workspace } from '@/plugin-api';

/** What the inbox stores for one person; id, time and the read/archived flags are added when it is recorded. */
export type NotificationDraft = Pick<Notification, 'userId' | 'kind' | 'target' | 'actorId' | 'text'>;

const EXCERPT = 200;
const excerpt = (text: string) => (text.length > EXCERPT ? `${text.slice(0, EXCERPT - 1)}…` : text);

/** Known people from `ids`, once each, without `except` (the one who acted). */
function others(ws: Workspace, ids: Iterable<Id>, except: Id | undefined): Id[] {
  return [...new Set(ids)].filter((id) => id !== except && !!ws.users[id]);
}

function draftsTo(userIds: Id[], kind: Notification['kind'], target: Ref, actorId: Id | undefined, text?: string): NotificationDraft[] {
  return userIds.map((userId) => ({ userId, kind, target, ...(actorId ? { actorId } : {}), ...(text ? { text } : {}) }));
}

/**
 * The notifications one domain event causes. Everything happens on this device, so the actor of a command is `meId`
 * (comments name their author). People never get notified about what they did themselves; notifications for other
 * people are kept too, so their inbox works when they use this device (`meId` switched).
 */
export function notificationsFor(ws: Workspace, event: DomainEvent): NotificationDraft[] {
  const actorId = ws.meId;
  switch (event.type) {
    case 'task.created':
    case 'task.assigned': {
      const task = ws.tasks[event.taskId];
      const to = event.type === 'task.assigned' ? event.assigneeId : task?.assigneeId;
      return task && to ? draftsTo(others(ws, [to], actorId), 'assigned', { type: 'task', id: task.id }, actorId) : [];
    }
    case 'task.completed': {
      const task = ws.tasks[event.taskId];
      return task && event.completed
        ? draftsTo(others(ws, task.followerIds, actorId), 'completed', { type: 'task', id: task.id }, actorId)
        : [];
    }
    case 'task.approval': {
      const task = ws.tasks[event.taskId];
      if (!task) {
        return [];
      }
      const people = [...task.followerIds, task.createdById, ...(task.assigneeId ? [task.assigneeId] : [])];
      return draftsTo(others(ws, people, actorId), 'approval', { type: 'task', id: task.id }, actorId, event.status);
    }
    case 'comment.added': {
      const story = ws.stories[event.storyId];
      if (!story) {
        return [];
      }
      const author = story.authorId;
      const { type, id } = story.target;
      const audience =
        type === 'task'
          ? (ws.tasks[id]?.followerIds ?? [])
          : type === 'message' && ws.messages[id]
            ? [ws.messages[id].authorId, ...ws.messages[id].recipientIds]
            : [];
      const mentioned = others(ws, event.mentions, author);
      const followers = others(ws, audience, author).filter((u) => !mentioned.includes(u));
      const text = excerpt(story.text);
      return [...draftsTo(mentioned, 'mention', story.target, author, text), ...draftsTo(followers, 'comment', story.target, author, text)];
    }
    case 'story.liked': {
      const story = ws.stories[event.storyId];
      return story ? draftsTo(others(ws, [story.authorId], event.userId), 'liked', story.target, event.userId, excerpt(story.text)) : [];
    }
    default:
      return [];
  }
}

/** Day (local `YYYY-MM-DD`) a moment falls on. */
const dayOf = (iso: string) => dates.today(new Date(iso));

/** "Due soon" for every open assigned task due today or tomorrow – once per person, task and day. */
export function dueSoonNotifications(ws: Workspace, now = new Date()): NotificationDraft[] {
  const day = dates.today(now);
  const soon = [day, dates.addDays(day, 1)];
  const done = new Set(
    Object.values(ws.notifications)
      .filter((n) => n.kind === 'due-soon' && dayOf(n.createdAt) === day)
      .map((n) => `${n.userId}:${n.target.id}`),
  );
  return Object.values(ws.tasks)
    .filter((t) => !t.completed && t.assigneeId && t.dueOn && soon.includes(t.dueOn) && !done.has(`${t.assigneeId}:${t.id}`))
    .map((t) => ({ userId: t.assigneeId!, kind: 'due-soon', target: { type: 'task', id: t.id }, text: t.dueOn }));
}
