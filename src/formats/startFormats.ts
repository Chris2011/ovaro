import type { Router } from 'vue-router';
import type { CommandRegistry } from '@/commands/registry';
import { provideService } from '@/plugin-host/serviceRegistry';
import { AppError } from '@/shared/errors';
import type { Disposable } from '@/shared/events';
import { toast } from '@/toast/toasts';
import type { WorkspaceSession } from '@/workspace/startWorkspace';
import {
  acceptedExtensions,
  formatFor,
  formats,
  readFile,
  registerFormat,
  textOf,
  type DataFile,
  type DataFormat,
  type ImportResult,
  type WorkspaceFragment,
} from './formats';
import { embedFiles } from '@/files/embeddedFiles';
import { applyImport, exportProject, type ImportSelection } from './diff';
import { mergeFragment } from './mergeFragment';
import { registerProjectMenuItem } from '@/projects/projectMenu';
import type { Workspace } from '@/workspace/types';

/** File formats for plugins: `ctx.services.get('formats')`. A plugin's formats go away when it is switched off. */
export interface FormatsService {
  register(format: DataFormat): Disposable;
  /** Every registered format (reactive). */
  list(): readonly DataFormat[];
  formatFor(name: string, type?: string, file?: DataFile): DataFormat | undefined;
  /** For a file picker's `accept`. */
  accept(): string;
  /** Reads a file; throws `format.unknown` or `format.broken`. */
  read(file: DataFile | File, formatId?: string): Promise<ImportResult>;
  text(file: DataFile): string;
}

export type { DataFile, DataFormat, ImportResult, WorkspaceFragment } from './formats';

declare module '@/plugin-api' {
  interface ServiceMap {
    formats: FormatsService;
  }
}

/** A copy of the document with the attached files inside; says when some had to stay out. */
async function withFiles<T extends Partial<Workspace>>(doc: T): Promise<T> {
  const copy = JSON.parse(JSON.stringify(doc)) as T;
  const left = await embedFiles(copy.attachments ?? {});
  if (left) {
    toast({ kind: 'info', text: 'data.filesLeftOut', params: { n: left }, timeoutMs: 15_000 });
  }
  return copy;
}

const toDataFile = async (file: DataFile | File): Promise<DataFile> =>
  file instanceof File ? { name: file.name, type: file.type, data: await file.arrayBuffer() } : file;

/** Opens the browser's file picker and resolves with the chosen file (undefined when cancelled). */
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

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const safeName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'ovaro';

/**
 * Offers the format registry as a service and the import/export commands: `data.import` (a file into the open
 * workspace – a project – or as a new workspace from a backup) and `data.export` (the workspace or one project).
 */
export function startFormats(commands: CommandRegistry, session: WorkspaceSession, router: Router): FormatsService {
  const service: FormatsService = {
    register: registerFormat,
    list: () => formats,
    formatFor,
    accept: acceptedExtensions,
    read: async (file, formatId) => readFile(await toDataFile(file), session.store.ws, formatId),
    text: textOf,
  };
  provideService('formats', service, {
    forPlugin: (_plugin, track) => ({ ...service, register: (format) => track(registerFormat(format)) }),
  });

  commands.register({
    id: 'workspace.importFragment',
    title: 'commands.importFragment',
    palette: false,
    undoable: true,
    description: 'Adds imported projects, sections, tasks, fields, tags and people (new ids) to the open workspace.',
    params: { type: 'object', properties: { fragment: { type: 'object' } }, required: ['fragment'] },
    run: (p: { fragment: WorkspaceFragment }) => mergeFragment(session.store.ws, p.fragment),
  });
  commands.register({
    id: 'data.import',
    title: 'commands.dataImport',
    category: 'app',
    remote: false,
    description: 'Imports a file: a backup becomes a new workspace, a project file (CSV, JSON, Trello) a new project.',
    params: { type: 'object', properties: { formatId: { type: 'string' } } },
    run: async (p?: { formatId?: string; file?: File }) => {
      const chosen = p?.formatId ? formats.find((f) => f.id === p.formatId) : undefined;
      const file = p?.file ?? (await pickFile(chosen ? chosen.extensions.map((e) => `.${e}`).join(',') : acceptedExtensions()));
      if (!file) {
        return undefined;
      }
      const result = await service.read(file, p?.formatId);
      if (result.kind === 'workspace') {
        await session.importWorkspace(result.workspace);
        toast({ kind: 'success', text: 'toast.importedWorkspace', params: { name: result.workspace.name } });
        await router.push('/home');
        return result.workspace.id;
      }
      const r = await commands.execute('workspace.importFragment', { fragment: result.fragment });
      if (!r.ok) {
        throw r.error;
      }
      await result.imported?.();
      const count = Object.keys(result.fragment.tasks ?? {}).length;
      toast({ kind: 'success', text: 'toast.importedTasks', params: { n: count } });
      if (result.projectId) {
        await router.push(`/projects/${result.projectId}`);
      }
      return result.projectId;
    },
  });
  commands.register({
    id: 'data.export',
    title: 'commands.dataExport',
    category: 'app',
    remote: false,
    description: 'Downloads the workspace or one project in a format (ovaro backup, csv, json, ics …).',
    params: { type: 'object', properties: { formatId: { type: 'string' }, projectId: { type: 'string' } }, required: ['formatId'] },
    run: async (p: { formatId: string; projectId?: string }) => {
      const format = formats.find((f) => f.id === p.formatId);
      if (!format?.write) {
        throw new AppError('format.unknown', `No format ${p.formatId}`, { name: p.formatId });
      }
      const ws = session.store.ws;
      const copy = format.files ? await withFiles(ws) : (JSON.parse(JSON.stringify(ws)) as Workspace);
      const { data, extension } = await format.write(copy, { projectId: p.projectId });
      const base = p.projectId ? (ws.projects[p.projectId]?.name ?? 'project') : ws.name;
      download(data, `${safeName(base)}.${extension}`);
    },
  });
  commands.register({
    id: 'data.exportProject',
    title: 'commands.dataExportProject',
    palette: false,
    remote: false,
    description: 'Downloads one project in Ovaro format (.ovaro) – with subtasks, comments, fields, tags and people.',
    params: { type: 'object', properties: { projectId: { type: 'string' }, id: { type: 'string' } } },
    run: async (p: { projectId?: string; id?: string }) => {
      const projectId = p.projectId ?? p.id ?? '';
      const project = session.store.ws.projects[projectId];
      if (!project) {
        throw new AppError('projects.notFound', 'Project not found', { id: projectId });
      }
      const file = exportProject(JSON.parse(JSON.stringify(session.store.ws)), projectId);
      file.data = await withFiles(file.data);
      download(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }), `${safeName(project.name)}.ovaro`);
    },
  });
  commands.register({
    id: 'data.exportAll',
    title: 'commands.dataExportAll',
    category: 'app',
    remote: false,
    description: 'Downloads the whole workspace in Ovaro format (.ovaro) – a full backup.',
    run: async () => {
      const ws = session.store.ws;
      download(
        new Blob([JSON.stringify(await withFiles(ws))], { type: 'application/json' }),
        `${safeName(ws.name)}-${new Date().toISOString().slice(0, 10)}.ovaro`,
      );
    },
  });
  commands.register({
    id: 'data.applyImport',
    title: 'commands.dataApplyImport',
    palette: false,
    remote: false,
    undoable: true,
    description: 'Takes the chosen tasks of an Ovaro file into the open workspace and deletes the chosen ones (one undo step).',
    params: {
      type: 'object',
      properties: { incoming: { type: 'object' }, selection: { type: 'object' } },
      required: ['incoming', 'selection'],
    },
    run: (p: { incoming: Workspace; selection: ImportSelection }) => applyImport(session.store.ws, p.incoming, p.selection),
  });
  commands.register({ id: 'data.open', title: 'commands.dataOpen', category: 'app', run: () => router.push('/data') });
  commands.register({
    id: 'data.openProject',
    title: 'commands.dataOpen',
    palette: false,
    remote: false,
    run: (p: { id?: string; projectId?: string }) => router.push({ path: '/data', query: { project: p.projectId ?? p.id } }),
  });
  registerProjectMenuItem({ id: 'core.data', label: 'commands.dataProjectMenu', icon: 'download', command: 'data.openProject' });
  return service;
}

export { textOf };
