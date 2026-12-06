import { API_VERSION, newId, type Id, type Notification, type Plugin, type Workspace } from '@/plugin-api';
import de from './i18n/de.json';
import en from './i18n/en.json';
import { dueSoonNotifications, notificationsFor, type NotificationDraft } from './notifications';

const KINDS: Notification['kind'][] = [
  'assigned',
  'comment',
  'mention',
  'completed',
  'due-soon',
  'status',
  'message',
  'approval',
  'liked',
  'added-follower',
  'rule',
];
const TARGET_TYPES = ['task', 'project', 'portfolio', 'goal', 'message', 'page', 'team'];
const DUE_CHECK_MS = 30 * 60_000;
let timer: ReturnType<typeof setInterval> | undefined;

/**
 * Inbox (MASTERPLAN 7.12): notifications built from domain events (assigned, comments, @mentions, completed, approvals,
 * likes), "due soon" checks, and `inbox.notify` for other plugins (status updates, messages). Page `/inbox` with
 * Activity / Bookmarks / Archive, filters, J/K/I/U and a reading pane with replies.
 */
export const inboxPlugin: Plugin = {
  manifest: {
    id: 'inbox',
    name: 'inbox.name',
    description: 'inbox.description',
    version: '1.0.1',
    icon: 'inbox',
    apiVersion: API_VERSION,
    builtin: true,
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    const workspace = ctx.services.get('workspace');
    const ws = () => ctx.workspace.get() as Workspace;

    const record = (drafts: NotificationDraft[]) =>
      workspace.mutate((w) => {
        const createdAt = new Date().toISOString();
        return drafts.map((draft) => {
          const id = newId();
          w.notifications[id] = { ...draft, id, createdAt, read: false, archived: false };
          return id;
        });
      });

    ctx.commands.register({
      id: 'inbox.record',
      title: 'inbox.commands.record',
      palette: false,
      // made by the app, not by the user: no undo step in between the user's own
      undoable: 'silent',
      remote: false,
      description: 'Stores notifications built from workspace events (used by the inbox itself).',
      params: {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                userId: { type: 'string' },
                kind: { type: 'string', enum: KINDS },
                target: { type: 'object' },
                actorId: { type: 'string' },
                text: { type: 'string' },
              },
              required: ['userId', 'kind', 'target'],
            },
          },
        },
        required: ['items'],
      },
      run: (p: { items: NotificationDraft[] }) => record(p.items),
    });

    ctx.commands.register({
      id: 'inbox.notify',
      title: 'inbox.commands.notify',
      palette: false,
      undoable: true,
      description: 'Notifies people (except me) in their inbox about a task, project, message, goal …; returns the new notification ids.',
      params: {
        type: 'object',
        properties: {
          userIds: { type: 'array', items: { type: 'string' }, description: 'Who gets notified' },
          kind: { type: 'string', enum: KINDS },
          targetType: { type: 'string', enum: TARGET_TYPES },
          targetId: { type: 'string' },
          text: { type: 'string', description: 'Short text shown with the notification' },
        },
        required: ['userIds', 'kind', 'targetType', 'targetId'],
      },
      run: (p: { userIds: Id[]; kind: Notification['kind']; targetType: Notification['target']['type']; targetId: Id; text?: string }) => {
        const w = ws();
        const to = [...new Set(p.userIds)].filter((u) => u !== w.meId && w.users[u]);
        return record(
          to.map((userId) => ({
            userId,
            kind: p.kind,
            target: { type: p.targetType, id: p.targetId },
            actorId: w.meId,
            ...(p.text ? { text: p.text } : {}),
          })),
        );
      },
    });

    ctx.commands.register({
      id: 'inbox.update',
      title: 'inbox.commands.update',
      palette: false,
      undoable: true,
      description: 'Marks notifications read or unread, archives or restores them, bookmarks them or removes the bookmark.',
      params: {
        type: 'object',
        properties: {
          ids: { type: 'array', items: { type: 'string' } },
          read: { type: 'boolean' },
          archived: { type: 'boolean' },
          bookmarked: { type: 'boolean' },
        },
        required: ['ids'],
      },
      run: (p: { ids: Id[]; read?: boolean; archived?: boolean; bookmarked?: boolean }) =>
        workspace.mutate((w) => {
          for (const id of p.ids) {
            const n = w.notifications[id];
            if (!n) {
              continue;
            }
            if (p.read !== undefined) {
              n.read = p.read;
            }
            if (p.archived !== undefined) {
              n.archived = p.archived;
              n.read ||= p.archived;
            }
            if (p.bookmarked !== undefined) {
              n.bookmarked = p.bookmarked;
            }
          }
        }),
    });

    // Runs inside the command that caused the event, so undo takes the notifications back with it.
    ctx.workspace.on((event) => {
      const drafts = notificationsFor(ws(), event);
      if (drafts.length) {
        void ctx.commands.execute('inbox.record', { items: drafts });
      }
    });
    const checkDueSoon = () => {
      const drafts = dueSoonNotifications(ws());
      if (drafts.length) {
        void ctx.commands.execute('inbox.record', { items: drafts });
      }
    };
    checkDueSoon();
    timer = setInterval(checkDueSoon, DUE_CHECK_MS);

    ctx.ui.registerRoute({ path: '/inbox', component: () => import('./InboxView.vue'), props: { ctx }, meta: { hub: 'work' } });
    ctx.ui.registerNavItem({
      id: 'inbox',
      hub: 'work',
      label: 'inbox.name',
      icon: 'inbox',
      to: '/inbox',
      order: 15,
      badge: () => Object.values(ws().notifications).filter((n) => n.userId === ws().meId && !n.read && !n.archived).length,
    });
  },
  deactivate() {
    clearInterval(timer);
  },
};
