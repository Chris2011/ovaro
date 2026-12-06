import {
  AppError,
  COLORS,
  newId,
  type EnumOption,
  type FieldValue,
  type Id,
  type Plugin,
  type Table,
  type TableColumn,
  type Workspace,
} from '@/plugin-api';
import de from './i18n/de.json';
import en from './i18n/en.json';
import { cellText, COLUMN_TYPES, parseCell, tableCsv } from './table';
import pkg from '../package.json';

const ID = { type: 'string', description: 'Table id' } as const;
const TYPE = { type: 'string', enum: COLUMN_TYPES } as const;
const OPTIONS = {
  type: 'array',
  description: 'Choices of a select column',
  items: {
    type: 'object',
    properties: { id: { type: 'string' }, name: { type: 'string' }, color: { type: 'string' }, enabled: { type: 'boolean' } },
  },
} as const;

/**
 * Tables (Knowledge hub): light databases with typed columns (text, number, select, date, person, checkbox, URL),
 * inline editing, sorting, filtering, CSV export and "rows to tasks".
 */
export const tablesPlugin: Plugin = {
  manifest: {
    id: 'tables',
    name: 'tables.name',
    description: 'tables.description',
    version: pkg.version,
    icon: pkg.ovaro.icon,
    apiVersion: pkg.ovaro.apiVersion,
    package: 'knowledge',
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    const mutate = <R>(change: (ws: Workspace) => R): R => ctx.services.get('workspace').mutate(change);
    const tableOf = (ws: Workspace, id: Id): Table => {
      const table = ws.tables[id];
      if (!table) {
        throw new AppError('table.notFound', `No table ${id}`, { id });
      }
      return table;
    };
    const columnOf = (table: Table, columnId: Id): TableColumn => {
      const column = table.columns.find((c) => c.id === columnId);
      if (!column) {
        throw new AppError('table.noColumn', `No column ${columnId}`, { id: columnId });
      }
      return column;
    };
    const option = (name: string, i: number): EnumOption => ({ id: newId(), name, color: COLORS[(i * 4) % COLORS.length]!, enabled: true });

    ctx.commands.register({
      id: 'table.create',
      title: 'tables.create',
      palette: false,
      undoable: true,
      description: 'Creates a table with a Name, Status, Owner and Date column and three empty rows. Returns its id.',
      params: { type: 'object', properties: { name: { type: 'string' }, projectId: { type: 'string' } } },
      run: (p?: { name?: string; projectId?: string }) =>
        mutate((ws) => {
          const status = [ctx.i18n.t('tables.defaults.todo'), ctx.i18n.t('tables.defaults.doing'), ctx.i18n.t('tables.defaults.done')];
          const table: Table = {
            id: newId(),
            name: p?.name ?? '',
            icon: 'table',
            columns: [
              { id: newId(), name: ctx.i18n.t('tables.defaults.name'), type: 'text', width: 240 },
              { id: newId(), name: ctx.i18n.t('tables.defaults.status'), type: 'select', options: status.map(option) },
              { id: newId(), name: ctx.i18n.t('tables.defaults.owner'), type: 'person' },
              { id: newId(), name: ctx.i18n.t('tables.defaults.date'), type: 'date' },
            ],
            rows: [0, 1, 2].map(() => ({ id: newId(), values: {} })),
            createdAt: new Date().toISOString(),
          };
          if (p?.projectId && ws.projects[p.projectId]) {
            table.projectId = p.projectId;
          }
          ws.tables[table.id] = table;
          return table.id;
        }),
    });
    ctx.commands.register({
      id: 'table.update',
      title: 'tables.update',
      palette: false,
      undoable: true,
      description: 'Renames a table, changes its icon or its linked project (empty to unlink).',
      params: {
        type: 'object',
        properties: { id: ID, name: { type: 'string' }, icon: { type: 'string' }, projectId: { type: 'string' } },
        required: ['id'],
      },
      run: (p: { id: Id; name?: string; icon?: string; projectId?: string }) =>
        mutate((ws) => {
          const table = tableOf(ws, p.id);
          if (p.name !== undefined) {
            table.name = p.name;
          }
          if (p.icon) {
            table.icon = p.icon;
          }
          if (p.projectId !== undefined) {
            if (p.projectId && ws.projects[p.projectId]) {
              table.projectId = p.projectId;
            } else {
              delete table.projectId;
            }
          }
        }),
    });
    ctx.commands.register({
      id: 'table.delete',
      title: 'tables.delete',
      palette: false,
      undoable: true,
      description: 'Deletes a table with all its rows.',
      params: { type: 'object', properties: { id: ID }, required: ['id'] },
      run: (p: { id: Id }) =>
        mutate((ws) => {
          tableOf(ws, p.id);
          delete ws.tables[p.id];
          ws.favorites = ws.favorites.filter((ref) => ref !== `table:${p.id}`);
        }),
    });
    ctx.commands.register({
      id: 'table.setCell',
      title: 'tables.setCell',
      palette: false,
      undoable: true,
      description:
        'Sets one cell: text/url as string, number, select option id, date YYYY-MM-DD, person user id, checkbox boolean; null clears.',
      params: {
        type: 'object',
        properties: {
          id: ID,
          rowId: { type: 'string' },
          columnId: { type: 'string' },
          value: { description: 'The new value, null to clear' },
        },
        required: ['id', 'rowId', 'columnId'],
      },
      run: (p: { id: Id; rowId: Id; columnId: Id; value?: FieldValue }) =>
        mutate((ws) => {
          const table = tableOf(ws, p.id);
          columnOf(table, p.columnId);
          const row = table.rows.find((r) => r.id === p.rowId);
          if (!row) {
            throw new AppError('table.noRow', `No row ${p.rowId}`, { id: p.rowId });
          }
          if (p.value == null || p.value === '') {
            delete row.values[p.columnId];
          } else {
            row.values[p.columnId] = p.value;
          }
        }),
    });
    ctx.commands.register({
      id: 'table.addRow',
      title: 'tables.addRow',
      palette: false,
      undoable: true,
      description: 'Adds a row at the end, optionally with values by column id. Returns the row id.',
      params: { type: 'object', properties: { id: ID, values: { type: 'object' } }, required: ['id'] },
      run: (p: { id: Id; values?: Record<Id, FieldValue> }) =>
        mutate((ws) => {
          const row = { id: newId(), values: { ...p.values } };
          tableOf(ws, p.id).rows.push(row);
          return row.id;
        }),
    });
    ctx.commands.register({
      id: 'table.deleteRow',
      title: 'tables.deleteRow',
      palette: false,
      undoable: true,
      description: 'Deletes a row.',
      params: { type: 'object', properties: { id: ID, rowId: { type: 'string' } }, required: ['id', 'rowId'] },
      run: (p: { id: Id; rowId: Id }) =>
        mutate((ws) => {
          const table = tableOf(ws, p.id);
          table.rows = table.rows.filter((r) => r.id !== p.rowId);
        }),
    });
    ctx.commands.register({
      id: 'table.addColumn',
      title: 'tables.addColumn',
      palette: false,
      undoable: true,
      description: 'Adds a typed column at the end. Returns the column id.',
      params: {
        type: 'object',
        properties: { id: ID, name: { type: 'string' }, type: TYPE, options: OPTIONS },
        required: ['id', 'name', 'type'],
      },
      run: (p: { id: Id; name: string; type: TableColumn['type']; options?: EnumOption[] }) =>
        mutate((ws) => {
          const column: TableColumn = { id: newId(), name: p.name, type: COLUMN_TYPES.includes(p.type) ? p.type : 'text' };
          if (column.type === 'select') {
            column.options = p.options ?? [];
          }
          tableOf(ws, p.id).columns.push(column);
          return column.id;
        }),
    });
    ctx.commands.register({
      id: 'table.updateColumn',
      title: 'tables.updateColumn',
      palette: false,
      undoable: true,
      description: 'Renames, retypes (values are converted where they fit, else cleared), resizes a column or sets its select options.',
      params: {
        type: 'object',
        properties: {
          id: ID,
          columnId: { type: 'string' },
          name: { type: 'string' },
          type: TYPE,
          options: OPTIONS,
          width: { type: 'number' },
        },
        required: ['id', 'columnId'],
      },
      run: (p: { id: Id; columnId: Id; name?: string; type?: TableColumn['type']; options?: EnumOption[]; width?: number }) =>
        mutate((ws) => {
          const table = tableOf(ws, p.id);
          const column = columnOf(table, p.columnId);
          if (p.name !== undefined) {
            column.name = p.name;
          }
          if (p.width !== undefined) {
            column.width = p.width;
          }
          if (p.options) {
            column.options = p.options;
            const ids = new Set(p.options.map((o) => o.id));
            for (const row of table.rows) {
              if (column.type === 'select' && row.values[column.id] != null && !ids.has(String(row.values[column.id]))) {
                delete row.values[column.id];
              }
            }
          }
          if (p.type && p.type !== column.type && COLUMN_TYPES.includes(p.type)) {
            const texts = new Map(table.rows.map((r) => [r.id, cellText(ws, column, r.values[column.id])]));
            column.type = p.type;
            if (p.type === 'select' && !column.options?.length) {
              column.options = [...new Set([...texts.values()].filter(Boolean))].slice(0, 30).map(option);
            }
            for (const row of table.rows) {
              const value = parseCell(ws, column, texts.get(row.id) ?? '');
              if (value === undefined) {
                delete row.values[column.id];
              } else {
                row.values[column.id] = value;
              }
            }
          }
        }),
    });
    ctx.commands.register({
      id: 'table.deleteColumn',
      title: 'tables.deleteColumn',
      palette: false,
      undoable: true,
      description: 'Deletes a column and its values.',
      params: { type: 'object', properties: { id: ID, columnId: { type: 'string' } }, required: ['id', 'columnId'] },
      run: (p: { id: Id; columnId: Id }) =>
        mutate((ws) => {
          const table = tableOf(ws, p.id);
          columnOf(table, p.columnId);
          table.columns = table.columns.filter((c) => c.id !== p.columnId);
          for (const row of table.rows) {
            delete row.values[p.columnId];
          }
        }),
    });
    ctx.commands.register({
      id: 'table.rowsToTasks',
      title: 'tables.toTasks',
      palette: false,
      undoable: true,
      description:
        'Creates a task in projectId per row with a name in nameColumnId; the first date column becomes the due date, the first person column the assignee.',
      params: {
        type: 'object',
        properties: { id: ID, projectId: { type: 'string' }, nameColumnId: { type: 'string' } },
        required: ['id', 'projectId', 'nameColumnId'],
      },
      run: async (p: { id: Id; projectId: Id; nameColumnId: Id }) => {
        const ws = ctx.services.get('workspace').get() as Workspace;
        const table = tableOf(ws, p.id);
        const name = columnOf(table, p.nameColumnId);
        const date = table.columns.find((c) => c.type === 'date');
        const person = table.columns.find((c) => c.type === 'person');
        const created: Id[] = [];
        for (const row of table.rows) {
          const text = cellText(ws, name, row.values[name.id]).trim();
          if (!text) {
            continue;
          }
          const due = date && row.values[date.id];
          const who = person && row.values[person.id];
          const r = await ctx.commands.execute<Id>('task.create', {
            name: text,
            projectId: p.projectId,
            ...(due ? { dueOn: due } : {}),
            ...(who && ws.users[String(who)] ? { assigneeId: who } : {}),
          });
          if (!r.ok) {
            throw r.error;
          }
          created.push(r.value);
        }
        return created;
      },
    });
    ctx.commands.register({
      id: 'table.new',
      title: 'tables.new',
      category: 'app',
      remote: false,
      description: 'Creates a table and opens it.',
      run: async () => {
        const r = await ctx.commands.execute<Id>('table.create', {});
        if (!r.ok) {
          throw r.error;
        }
        await ctx.ui.navigate(`/tables/${r.value}`);
        return r.value;
      },
    });
    ctx.commands.register({
      id: 'table.exportCsv',
      title: 'tables.exportCsv',
      palette: false,
      remote: false,
      readOnly: true,
      description: 'Downloads a table as a CSV file.',
      params: { type: 'object', properties: { id: ID }, required: ['id'] },
      run: (p: { id: Id }) => {
        const ws = ctx.workspace.get() as Workspace;
        const table = tableOf(ws, p.id);
        const url = URL.createObjectURL(new Blob([`﻿${tableCsv(ws, table)}`], { type: 'text/csv' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(table.name || 'table').replace(/[\\/:*?"<>|]+/g, '-')}.csv`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
    });

    const view = () => import('./TablesView.vue');
    ctx.ui.registerRoute({ path: '/tables', component: view, props: { ctx }, meta: { hub: 'knowledge' } });
    ctx.ui.registerRoute({ path: '/tables/:id', component: view, props: { ctx }, meta: { hub: 'knowledge' } });
    ctx.ui.registerNavItem({ id: 'tables', hub: 'knowledge', label: 'tables.nav', icon: 'table', to: '/tables', order: 20 });
    ctx.ui.registerCreateItem({ id: 'table', label: 'tables.createItem', icon: 'table', command: 'table.new' });
  },
};

export default tablesPlugin;
