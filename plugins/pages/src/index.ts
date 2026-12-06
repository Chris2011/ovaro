import { AppError, newId, type Id, type Page, type Plugin, type Workspace } from '@/plugin-api';
import de from './i18n/de.json';
import en from './i18n/en.json';
import { openChecklistItems, pageMarkdown } from './markdown';
import pkg from '../package.json';

const ID = { type: 'string', description: 'Page id' } as const;

/**
 * Pages (Knowledge hub): a wiki of nested Markdown pages with a live preview, slash menu, mentions, comments,
 * favourites, a link to a project and "checklist to tasks". Each page can be downloaded as Markdown.
 */
export const pagesPlugin: Plugin = {
  manifest: {
    id: 'pages',
    name: 'pages.name',
    description: 'pages.description',
    version: pkg.version,
    icon: pkg.ovaro.icon,
    apiVersion: pkg.ovaro.apiVersion,
    package: 'knowledge',
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    const mutate = <R>(change: (ws: Workspace) => R): R => ctx.services.get('workspace').mutate(change);
    const pageOf = (ws: Workspace, id: Id): Page => {
      const page = ws.pages[id];
      if (!page) {
        throw new AppError('page.notFound', `No page ${id}`, { id });
      }
      return page;
    };
    // The page and every page below it.
    const subtree = (ws: Workspace, id: Id): Id[] => [
      id,
      ...Object.values(ws.pages)
        .filter((p) => p.parentId === id)
        .flatMap((p) => subtree(ws, p.id)),
    ];

    ctx.commands.register({
      id: 'page.create',
      title: 'pages.create',
      palette: false,
      undoable: true,
      description: 'Creates a page (Markdown), optionally below parentId and linked to projectId. Returns its id.',
      params: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          content: { type: 'string' },
          icon: { type: 'string' },
          parentId: { type: 'string' },
          projectId: { type: 'string' },
        },
      },
      run: (p?: { title?: string; content?: string; icon?: string; parentId?: string; projectId?: string }) =>
        mutate((ws) => {
          const stamp = new Date().toISOString();
          const page: Page = {
            id: newId(),
            title: p?.title ?? '',
            icon: p?.icon || 'files',
            content: p?.content ?? '',
            authorId: ws.meId,
            createdAt: stamp,
            updatedAt: stamp,
          };
          if (p?.parentId && ws.pages[p.parentId]) {
            page.parentId = p.parentId;
          }
          if (p?.projectId && ws.projects[p.projectId]) {
            page.projectId = p.projectId;
          }
          ws.pages[page.id] = page;
          return page.id;
        }),
    });
    ctx.commands.register({
      id: 'page.update',
      title: 'pages.update',
      palette: false,
      undoable: true,
      description: 'Changes the title, icon, Markdown content or linked project (empty to unlink) of a page.',
      params: {
        type: 'object',
        properties: {
          id: ID,
          title: { type: 'string' },
          icon: { type: 'string' },
          content: { type: 'string' },
          projectId: { type: 'string', description: 'Project id, empty to unlink' },
        },
        required: ['id'],
      },
      run: (p: { id: Id; title?: string; icon?: string; content?: string; projectId?: string }) =>
        mutate((ws) => {
          const page = pageOf(ws, p.id);
          if (p.title !== undefined) {
            page.title = p.title;
          }
          if (p.icon) {
            page.icon = p.icon;
          }
          if (p.content !== undefined) {
            page.content = p.content;
          }
          if (p.projectId !== undefined) {
            if (p.projectId && ws.projects[p.projectId]) {
              page.projectId = p.projectId;
            } else {
              delete page.projectId;
            }
          }
          page.updatedAt = new Date().toISOString();
        }),
    });
    ctx.commands.register({
      id: 'page.delete',
      title: 'pages.delete',
      palette: false,
      undoable: true,
      description: 'Deletes a page with all pages below it, their comments and favourites.',
      params: { type: 'object', properties: { id: ID }, required: ['id'] },
      run: (p: { id: Id }) =>
        mutate((ws) => {
          const ids = new Set(subtree(ws, pageOf(ws, p.id).id));
          for (const id of ids) {
            delete ws.pages[id];
          }
          for (const s of Object.values(ws.stories)) {
            if (s.target.type === 'page' && ids.has(s.target.id)) {
              delete ws.stories[s.id];
            }
          }
          ws.favorites = ws.favorites.filter((ref) => !(ref.startsWith('page:') && ids.has(ref.slice(5))));
          ws.recent = ws.recent.filter((ref) => !(ref.startsWith('page:') && ids.has(ref.slice(5))));
          return [...ids];
        }),
    });
    ctx.commands.register({
      id: 'page.move',
      title: 'pages.move',
      palette: false,
      undoable: true,
      description: 'Moves a page below another page (parentId), or to the top level when parentId is missing.',
      params: {
        type: 'object',
        properties: { id: ID, parentId: { type: 'string', description: 'New parent page, none for the top level' } },
        required: ['id'],
      },
      run: (p: { id: Id; parentId?: Id }) =>
        mutate((ws) => {
          const page = pageOf(ws, p.id);
          if (!p.parentId) {
            delete page.parentId;
            return;
          }
          if (subtree(ws, page.id).includes(p.parentId) || !ws.pages[p.parentId]) {
            throw new AppError('page.cycle', 'A page cannot move below itself', { id: p.id });
          }
          page.parentId = p.parentId;
        }),
    });
    ctx.commands.register({
      id: 'page.checklistToTasks',
      title: 'pages.toTasks',
      palette: false,
      undoable: true,
      description: 'Creates a task in projectId for every open checklist item ("- [ ] …") of a page and links the item to it.',
      params: { type: 'object', properties: { id: ID, projectId: { type: 'string' } }, required: ['id', 'projectId'] },
      run: async (p: { id: Id; projectId: Id }) => {
        const page = pageOf(ctx.services.get('workspace').get() as Workspace, p.id);
        const lines = page.content.split('\n');
        const created: Id[] = [];
        for (const item of openChecklistItems(page.content)) {
          const r = await ctx.commands.execute<Id>('task.create', {
            name: item.text,
            projectId: p.projectId,
            notes: `[${page.title || ctx.i18n.t('pages.untitled')}](page:${page.id})`,
          });
          if (!r.ok) {
            throw r.error;
          }
          created.push(r.value);
          lines[item.line] = `${item.prefix}[${item.text}](task:${r.value})`;
        }
        mutate((ws) => {
          pageOf(ws, p.id).content = lines.join('\n');
        });
        return created;
      },
    });
    ctx.commands.register({
      id: 'page.new',
      title: 'pages.new',
      category: 'app',
      remote: false,
      description: 'Creates an empty page and opens it.',
      run: async () => {
        const r = await ctx.commands.execute<Id>('page.create', {});
        if (!r.ok) {
          throw r.error;
        }
        await ctx.ui.navigate(`/pages/${r.value}`);
        return r.value;
      },
    });
    ctx.commands.register({
      id: 'page.exportMarkdown',
      title: 'pages.export',
      palette: false,
      remote: false,
      readOnly: true,
      description: 'Downloads a page as a Markdown file.',
      params: { type: 'object', properties: { id: ID }, required: ['id'] },
      run: (p: { id: Id }) => {
        const page = pageOf(ctx.workspace.get() as Workspace, p.id);
        const url = URL.createObjectURL(new Blob([pageMarkdown(page)], { type: 'text/markdown' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(page.title || 'page').replace(/[\\/:*?"<>|]+/g, '-')}.md`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
    });

    const view = () => import('./PagesView.vue');
    ctx.ui.registerRoute({ path: '/pages', component: view, props: { ctx }, meta: { hub: 'knowledge' } });
    ctx.ui.registerRoute({ path: '/pages/:id', component: view, props: { ctx }, meta: { hub: 'knowledge' } });
    ctx.ui.registerNavItem({ id: 'pages', hub: 'knowledge', label: 'pages.nav', icon: 'files', to: '/pages', order: 10 });
    ctx.ui.registerCreateItem({ id: 'page', label: 'pages.createItem', icon: 'files', command: 'page.new' });
  },
};

export default pagesPlugin;
