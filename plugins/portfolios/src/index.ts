import {
  AppError,
  COLORS,
  newId,
  type Color,
  type FieldValue,
  type Id,
  type Plugin,
  type Portfolio,
  type StatusColor,
  type Workspace,
} from '@/plugin-api';
import de from './i18n/de.json';
import en from './i18n/en.json';
import PortfolioPage from './PortfolioPage.vue';
import PortfoliosPage from './PortfoliosPage.vue';
import type { FieldValues } from './rows';
import pkg from '../package.json';

const STATUSES: StatusColor[] = ['on_track', 'at_risk', 'off_track', 'on_hold', 'complete'];
const ITEM = { type: 'string', description: 'project:<id> or portfolio:<id>' } as const;

/**
 * Portfolios (MASTERPLAN 7.15): projects and nested portfolios in one place – a list with status, progress, owner,
 * dates and fields, a timeline, the workload of their people, a dashboard and status updates.
 */
export const portfoliosPlugin: Plugin = {
  manifest: {
    id: 'portfolios',
    name: 'portfolios.name',
    description: 'portfolios.description',
    version: pkg.version,
    icon: pkg.ovaro.icon,
    apiVersion: pkg.ovaro.apiVersion,
    package: 'strategy',
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    const mutate = <R>(change: (ws: Workspace) => R): R => ctx.services.get('workspace').mutate(change);
    const need = (ws: Workspace, id: Id): Portfolio => {
      const p = ws.portfolios[id];
      if (!p) {
        throw new AppError('portfolios.notFound', `Portfolio "${id}" not found`, { id });
      }
      return p;
    };
    /** Portfolios inside `id` (nested), `id` included – adding one of them to `id` would be a loop. */
    const inside = (ws: Workspace, id: Id, out = new Set<Id>()): Set<Id> => {
      if (!out.has(id)) {
        out.add(id);
        ws.portfolios[id]?.items.filter((i) => i.startsWith('portfolio:')).forEach((i) => inside(ws, i.slice(10), out));
      }
      return out;
    };

    ctx.commands.register({
      id: 'portfolio.create',
      title: 'portfolios.commands.create',
      palette: false,
      undoable: true,
      description: 'Creates a portfolio and returns its id.',
      params: { type: 'object', properties: { name: { type: 'string' }, color: { type: 'string', enum: COLORS } }, required: ['name'] },
      run: (p: { name: string; color?: Color }) =>
        mutate((ws) => {
          if (!p.name?.trim()) {
            throw new AppError('portfolios.emptyName', 'A portfolio needs a name');
          }
          const id = newId();
          ws.portfolios[id] = {
            id,
            name: p.name.trim(),
            color: p.color && COLORS.includes(p.color) ? p.color : 'purple',
            ownerId: ws.meId,
            memberIds: [ws.meId],
            items: [],
            customFieldIds: [],
            privacy: 'public',
            createdAt: new Date().toISOString(),
          };
          return id;
        }),
    });
    ctx.commands.register({
      id: 'portfolio.setFieldValue',
      title: 'portfolios.commands.setFieldValue',
      palette: false,
      undoable: true,
      description: 'Sets the value of a portfolio field for one of its rows (a project or nested portfolio); null clears it.',
      params: {
        type: 'object',
        properties: { id: { type: 'string' }, item: ITEM, fieldId: { type: 'string' }, value: {} },
        required: ['id', 'item', 'fieldId'],
      },
      run: (p: { id: Id; item: string; fieldId: Id; value?: FieldValue }) =>
        mutate((ws) => {
          const portfolio = need(ws, p.id);
          const row = ((portfolio.values ??= {})[p.item] ??= {});
          if (p.value == null || p.value === '') {
            delete row[p.fieldId];
          } else {
            row[p.fieldId] = p.value;
          }
        }),
    });
    ctx.commands.register({
      id: 'portfolio.importValues',
      title: 'portfolios.commands.importValues',
      palette: false,
      remote: false,
      // a one-time move of values from older versions (plugin storage): no undo step
      undoable: 'silent',
      run: (p: { values: FieldValues }) =>
        mutate((ws) => {
          const moved: Id[] = [];
          for (const [id, rows] of Object.entries(p.values)) {
            const portfolio = ws.portfolios[id];
            if (portfolio) {
              portfolio.values = { ...rows, ...portfolio.values };
              moved.push(id);
            }
          }
          return moved;
        }),
    });
    ctx.commands.register({
      id: 'portfolio.update',
      title: 'portfolios.commands.update',
      palette: false,
      undoable: true,
      description: 'Changes a portfolio: name, colour, owner, members, its custom field columns.',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          color: { type: 'string', enum: COLORS },
          ownerId: { type: 'string' },
          memberIds: { type: 'array', items: { type: 'string' } },
          customFieldIds: { type: 'array', items: { type: 'string' } },
        },
        required: ['id'],
      },
      run: (p: Partial<Portfolio> & { id: Id }) =>
        mutate((ws) => {
          const portfolio = need(ws, p.id);
          if (p.name !== undefined) {
            if (!p.name.trim()) {
              throw new AppError('portfolios.emptyName', 'A portfolio needs a name');
            }
            portfolio.name = p.name.trim();
          }
          if (p.color && COLORS.includes(p.color)) {
            portfolio.color = p.color;
          }
          if (p.ownerId && ws.users[p.ownerId]) {
            portfolio.ownerId = p.ownerId;
          }
          if (p.memberIds) {
            portfolio.memberIds = p.memberIds.filter((id) => ws.users[id]);
          }
          if (p.customFieldIds) {
            portfolio.customFieldIds = p.customFieldIds.filter((id) => ws.customFields[id]);
          }
        }),
    });
    ctx.commands.register({
      id: 'portfolio.delete',
      title: 'portfolios.commands.delete',
      palette: false,
      undoable: true,
      description: 'Deletes a portfolio (its projects stay); it leaves other portfolios and goals.',
      params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      run: (p: { id: Id }) =>
        mutate((ws) => {
          need(ws, p.id);
          const ref = `portfolio:${p.id}`;
          for (const other of Object.values(ws.portfolios)) {
            other.items = other.items.filter((i) => i !== ref);
          }
          for (const goal of Object.values(ws.goals)) {
            goal.supportingPortfolioIds = goal.supportingPortfolioIds.filter((id) => id !== p.id);
          }
          ws.favorites = ws.favorites.filter((r) => r !== ref);
          ws.recent = ws.recent.filter((r) => r !== ref);
          delete ws.portfolios[p.id];
        }),
    });
    ctx.commands.register({
      id: 'portfolio.addItem',
      title: 'portfolios.commands.addItem',
      palette: false,
      undoable: true,
      description:
        'Adds a project or a nested portfolio to a portfolio at `index` (end by default); an item already there moves to `index` (reorder).',
      params: {
        type: 'object',
        properties: { id: { type: 'string' }, item: ITEM, index: { type: 'integer', minimum: 0 } },
        required: ['id', 'item'],
      },
      run: (p: { id: Id; item: string; index?: number }) =>
        mutate((ws) => {
          const portfolio = need(ws, p.id);
          const [kind, ref = ''] = p.item.split(':');
          const exists = kind === 'project' ? !!ws.projects[ref] : kind === 'portfolio' && !!ws.portfolios[ref];
          if (!exists) {
            throw new AppError('portfolios.badItem', 'Project or portfolio not found', { item: p.item });
          }
          if (kind === 'portfolio' && inside(ws, ref).has(p.id)) {
            throw new AppError('portfolios.loop', 'A portfolio cannot contain itself', { item: p.item });
          }
          const items = portfolio.items.filter((i) => i !== p.item);
          items.splice(Math.min(p.index ?? items.length, items.length), 0, p.item);
          portfolio.items = items;
        }),
    });
    ctx.commands.register({
      id: 'portfolio.removeItem',
      title: 'portfolios.commands.removeItem',
      palette: false,
      undoable: true,
      description: 'Removes a project or nested portfolio from a portfolio (it is not deleted).',
      params: { type: 'object', properties: { id: { type: 'string' }, item: ITEM }, required: ['id', 'item'] },
      run: (p: { id: Id; item: string }) =>
        mutate((ws) => {
          const portfolio = need(ws, p.id);
          portfolio.items = portfolio.items.filter((i) => i !== p.item);
        }),
    });
    ctx.commands.register({
      id: 'portfolio.setStatus',
      title: 'portfolios.commands.setStatus',
      palette: false,
      undoable: true,
      description: 'Posts a status update (status, title, Markdown text) to a portfolio.',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          status: { type: 'string', enum: STATUSES },
          title: { type: 'string' },
          text: { type: 'string' },
        },
        required: ['id', 'status'],
      },
      run: (p: { id: Id; status: StatusColor; title?: string; text?: string }) =>
        mutate((ws) => {
          const portfolio = need(ws, p.id);
          if (!STATUSES.includes(p.status)) {
            throw new AppError('portfolios.badStatus', `Unknown status "${p.status}"`, { status: p.status });
          }
          const id = newId();
          ws.statusUpdates[id] = {
            id,
            target: { type: 'portfolio', id: portfolio.id },
            status: p.status,
            title: p.title?.trim() || portfolio.name,
            text: p.text ?? '',
            authorId: ws.meId,
            createdAt: new Date().toISOString(),
          };
          return id;
        }),
    });
    ctx.commands.register({
      id: 'portfolios.new',
      title: 'portfolios.commands.new',
      remote: false,
      run: async () => {
        const r = await ctx.commands.execute<Id>('portfolio.create', { name: ctx.i18n.t('portfolios.untitled') });
        if (r.ok) {
          await ctx.ui.navigate(`/portfolios/${r.value}`);
        }
      },
    });

    ctx.ui.registerRoute({ path: '/portfolios', component: PortfoliosPage, props: { ctx }, meta: { hub: 'work' } });
    ctx.ui.registerRoute({ path: '/portfolios/:id', component: PortfolioPage, props: { ctx }, meta: { hub: 'work' } });
    // values kept in plugin storage by older versions move into the workspace (undoable and in backups from now on)
    void (async () => {
      const old = await ctx.storage.get<FieldValues>('values', {});
      if (Object.keys(old).length) {
        const r = await ctx.commands.execute<Id[]>('portfolio.importValues', { values: old });
        if (r.ok) {
          const left = Object.fromEntries(Object.entries(old).filter(([id]) => !r.value.includes(id)));
          await ctx.storage.set('values', left);
        }
      }
    })();
    ctx.ui.registerNavItem({ id: 'portfolios', hub: 'work', label: 'portfolios.name', icon: 'portfolio', to: '/portfolios', order: 40 });
    ctx.ui.registerCreateItem({ id: 'portfolio', label: 'portfolios.portfolio', icon: 'portfolio', command: 'portfolios.new', order: 30 });
  },
};

export default portfoliosPlugin;
