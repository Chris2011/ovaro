import { API_VERSION, AppError, newId, type Id, type Message, type Plugin, type Workspace } from '@/plugin-api';
import de from './i18n/de.json';
import en from './i18n/en.json';
import MessagesView from './MessagesView.vue';

/** shortcut: `Message` has no `likes` in the core model yet; kept as an extra field until it does. */
export type LikedMessage = Message & { likes?: Id[] };

const mentionsIn = (text: string): Id[] => [...text.matchAll(/@\[[^\]]*\]\(user:([^)]+)\)/g)].map((m) => m[1]!);

/**
 * Messages (MASTERPLAN 7.8): conversations in a project, not tied to one task – title, Markdown text, the project
 * members as recipients, comments, likes and "convert to task". Project tab, Create menu entry and commands.
 */
export const messagesPlugin: Plugin = {
  manifest: {
    id: 'messages',
    name: 'messages.name',
    description: 'messages.description',
    version: '1.0.1',
    icon: 'message',
    apiVersion: API_VERSION,
    builtin: true,
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    const workspace = ctx.services.get('workspace');
    const message = (w: Workspace, id: Id): LikedMessage => {
      const m = w.messages[id];
      if (!m) {
        throw new AppError('messages.notFound', `Message "${id}" not found`, { id });
      }
      return m;
    };

    ctx.commands.register({
      id: 'message.post',
      title: 'messages.commands.post',
      palette: false,
      undoable: true,
      description:
        'Posts a message (title, Markdown text) in a project to its members (or recipientIds) and notifies them; returns its id.',
      params: {
        type: 'object',
        properties: {
          projectId: { type: 'string' },
          title: { type: 'string' },
          text: { type: 'string', description: 'Markdown; mention people as @[Name](user:<id>)' },
          recipientIds: { type: 'array', items: { type: 'string' }, description: 'Default: the project members' },
        },
        required: ['projectId', 'title'],
      },
      run: (p: { projectId: Id; title: string; text?: string; recipientIds?: Id[] }) => {
        const title = p.title?.trim();
        if (!title) {
          throw new AppError('messages.noTitle', 'A message needs a title');
        }
        const text = p.text ?? '';
        const { id, notify } = workspace.mutate((w) => {
          const project = w.projects[p.projectId];
          if (!project) {
            throw new AppError('projects.notFound', `Project "${p.projectId}" not found`, { id: p.projectId });
          }
          const recipientIds = [...new Set(p.recipientIds ?? [project.ownerId, ...project.memberIds])].filter(
            (u) => u !== w.meId && w.users[u],
          );
          const messageId = newId();
          w.messages[messageId] = {
            id: messageId,
            target: { type: 'project', id: project.id },
            title,
            text,
            authorId: w.meId,
            recipientIds,
            createdAt: new Date().toISOString(),
          };
          return { id: messageId, notify: [...recipientIds, ...mentionsIn(text)] };
        });
        void ctx.commands.execute('inbox.notify', { userIds: notify, kind: 'message', targetType: 'message', targetId: id, text: title });
        return id;
      },
    });

    ctx.commands.register({
      id: 'message.delete',
      title: 'messages.commands.delete',
      palette: false,
      undoable: true,
      description: 'Deletes a message and its comments.',
      params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      run: (p: { id: Id }) =>
        workspace.mutate((w) => {
          message(w, p.id);
          delete w.messages[p.id];
          for (const story of Object.values(w.stories)) {
            if (story.target.type === 'message' && story.target.id === p.id) {
              delete w.stories[story.id];
            }
          }
        }),
    });

    ctx.commands.register({
      id: 'message.like',
      title: 'messages.commands.like',
      palette: false,
      undoable: true,
      description: 'Likes a message or takes the like back.',
      params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      run: (p: { id: Id }) =>
        workspace.mutate((w) => {
          const m = message(w, p.id);
          const likes = (m.likes ??= []);
          const i = likes.indexOf(w.meId);
          if (i >= 0) {
            likes.splice(i, 1);
          } else {
            likes.push(w.meId);
          }
        }),
    });

    ctx.commands.register({
      id: 'message.new',
      title: 'messages.commands.new',
      description: 'Opens the message composer of the open project, or asks for the project first.',
      remote: false,
      run: async () => {
        const projectId = /^\/projects\/([^/?#]+)/.exec(ctx.ui.page().path)?.[1];
        await ctx.ui.navigate(projectId ? `/projects/${projectId}/messages?compose=1` : '/messages');
      },
    });

    ctx.ui.registerProjectView({
      kind: 'messages',
      label: 'views.messages',
      icon: 'message',
      component: MessagesView,
      props: { ctx },
      order: 70,
    });
    ctx.ui.registerCreateItem({ id: 'message', label: 'messages.create', icon: 'message', command: 'message.new', order: 40 });
    ctx.ui.registerRoute({ path: '/messages', component: () => import('./PickProject.vue'), props: { ctx }, meta: { hub: 'work' } });
  },
};
