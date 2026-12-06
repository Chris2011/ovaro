import { API_VERSION, parseCsv, toCsv, type Plugin, type Workspace } from '@/plugin-api';
import { attachToProject, buildFragment, guessMapping, projectRows, type Fragment } from './csv';
import de from './i18n/de.json';
import en from './i18n/en.json';
import { pending } from './pending';

/** Opens the browser's file picker; resolves with the chosen file (undefined when cancelled). */
function pickFile(accept: string): Promise<File | undefined> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.addEventListener('change', () => resolve(input.files?.[0]));
    input.addEventListener('cancel', () => resolve(undefined));
    input.click();
  });
}

/**
 * CSV import and export of projects. Export: one row per task (subtasks after their parent) with the usual columns
 * and custom fields by name. Import: `format-csv.import` reads a file and opens a page to map each column and choose
 * the project; `data.import` reads CSV with the automatic mapping into a new project.
 */
export const formatCsvPlugin: Plugin = {
  manifest: {
    id: 'format-csv',
    name: 'format-csv.name',
    description: 'format-csv.description',
    version: '1.0.1',
    icon: 'table',
    apiVersion: API_VERSION,
    builtin: true,
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    const formats = ctx.services.get('formats');
    formats.register({
      id: 'csv',
      name: 'format-csv.format',
      extensions: ['csv', 'tsv'],
      mimeTypes: ['text/csv', 'text/tab-separated-values'],
      scopes: ['project'],
      read: async (file, ws) => {
        const [header, ...rows] = parseCsv(formats.text(file));
        if (!header) {
          throw new Error('The file is empty');
        }
        const { fragment, projectId } = buildFragment(ws, header, rows, guessMapping(header, ws), {
          projectName: file.name.replace(/\.[^.]+$/, ''),
        });
        return { kind: 'fragment', fragment, projectId };
      },
      // A BOM, so spreadsheet apps read UTF-8.
      write: async (ws, scope) => ({
        data: new Blob([`﻿${toCsv(projectRows(ws, scope.projectId ?? ''))}`], { type: 'text/csv' }),
        extension: 'csv',
      }),
    });

    ctx.commands.register({
      id: 'format-csv.exportProject',
      title: 'format-csv.exportProject',
      palette: false,
      remote: false,
      description: 'Downloads the tasks of a project as a CSV file.',
      params: { type: 'object', properties: { projectId: { type: 'string' } }, required: ['projectId'] },
      run: async (p: { projectId: string }) => {
        const r = await ctx.commands.execute('data.export', { formatId: 'csv', projectId: p.projectId });
        if (!r.ok) {
          throw r.error;
        }
      },
    });
    ctx.commands.register({
      id: 'format-csv.import',
      title: 'format-csv.import',
      category: 'app',
      remote: false,
      description: 'Picks a CSV file and opens the page that maps its columns to task fields before importing.',
      params: { type: 'object', properties: { projectId: { type: 'string', description: 'Preselected target project' } } },
      run: async (p?: { projectId?: string }) => {
        const file = await pickFile('.csv,.tsv,.txt');
        if (!file) {
          return;
        }
        pending.value = {
          name: file.name,
          rows: parseCsv(formats.text({ name: file.name, type: file.type, data: await file.arrayBuffer() })),
          projectId: p?.projectId,
        };
        await ctx.ui.navigate('/format-csv/import');
      },
    });
    ctx.commands.register({
      id: 'format-csv.apply',
      title: 'format-csv.import',
      palette: false,
      undoable: true,
      description: 'Adds an imported fragment (new ids) and lists its sections, tasks and fields in the project projectId.',
      params: {
        type: 'object',
        properties: { fragment: { type: 'object' }, projectId: { type: 'string' } },
        required: ['fragment', 'projectId'],
      },
      run: async (p: { fragment: Fragment; projectId: string }) => {
        const r = await ctx.commands.execute<string[]>('workspace.importFragment', { fragment: p.fragment });
        if (!r.ok) {
          throw r.error;
        }
        ctx.services.get('workspace').mutate((ws: Workspace) => attachToProject(ws, p.fragment, p.projectId));
        return r.value;
      },
    });

    ctx.ui.registerRoute({ path: '/format-csv/import', component: () => import('./CsvImportView.vue'), props: { ctx } });
    ctx.ui.registerProjectMenuItem({
      id: 'export',
      label: 'format-csv.exportProject',
      icon: 'download',
      command: 'format-csv.exportProject',
    });
    ctx.ui.registerProjectMenuItem({ id: 'import', label: 'format-csv.import', icon: 'upload', command: 'format-csv.import' });
  },
};
