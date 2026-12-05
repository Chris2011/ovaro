import { shallowReactive } from 'vue';
import { contribute } from '@/shared/contributions';
import { AppError } from '@/shared/errors';
import type { Disposable } from '@/shared/events';
import { migrateWorkspace } from '@/workspace/schema';
import type { Workspace } from '@/workspace/types';

/** A file as it arrives: from the file picker or drag & drop. */
export interface DataFile {
  name: string;
  /** MIME type, often empty. */
  type: string;
  data: ArrayBuffer;
}

/**
 * Part of a workspace to add to the open one (an imported project with its sections, tasks, fields, tags, people).
 * Ids must be new; `workspace.importFragment` merges it and puts assigned tasks into My tasks.
 */
export type WorkspaceFragment = Partial<
  Pick<
    Workspace,
    'projects' | 'sections' | 'tasks' | 'customFields' | 'tags' | 'users' | 'stories' | 'teams' | 'goals' | 'portfolios' | 'pages'
  >
>;

export type ImportResult =
  | { kind: 'workspace'; workspace: Workspace }
  | { kind: 'fragment'; fragment: WorkspaceFragment; projectId?: string };

/** A file format a plugin teaches Ovaro: reading turns a file into a workspace or a fragment, writing the other way. */
export interface DataFormat {
  /** Unique, e.g. `csv`. */
  id: string;
  /** i18n key (or plain text), e.g. "CSV (spreadsheet)". */
  name: string;
  /** Lower case, without the dot. */
  extensions: string[];
  mimeTypes?: string[];
  /** What `write` can export: the whole workspace, or one project. */
  scopes: ('workspace' | 'project')[];
  read?(file: DataFile, ws: Workspace): Promise<ImportResult>;
  write?(ws: Workspace, scope: { projectId?: string }): Promise<{ data: Blob; extension: string }>;
}

export const formats = shallowReactive<DataFormat[]>([]);

export const registerFormat = (format: DataFormat): Disposable => contribute(formats, format);

const extensionOf = (name: string) => /\.([^./\\]+)$/.exec(name.toLowerCase())?.[1] ?? '';

/** The format that reads this file: by its extension, else by its MIME type. */
export function formatFor(name: string, type = ''): DataFormat | undefined {
  const readable = formats.filter((f) => f.read);
  const extension = extensionOf(name);
  return readable.find((f) => f.extensions.includes(extension)) ?? readable.find((f) => type !== '' && f.mimeTypes?.includes(type));
}

/** For a file picker: every extension that can be opened (".csv,.json …"). */
export const acceptedExtensions = (): string =>
  [...new Set(formats.filter((f) => f.read).flatMap((f) => f.extensions))].map((e) => `.${e}`).join(',');

/**
 * Reads a file with the format that knows it. A whole workspace is checked like a stored one, so a plugin can never
 * hand broken data to the rest of the app. Errors: `format.unknown`, `format.broken`.
 */
export async function readFile(file: DataFile, ws: Workspace, formatId?: string): Promise<ImportResult> {
  const format = formatId ? formats.find((f) => f.id === formatId) : formatFor(file.name, file.type);
  if (!format?.read) {
    throw new AppError('format.unknown', `No format reads "${file.name}"`, { name: file.name });
  }
  let result: ImportResult;
  try {
    result = await format.read(file, ws);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new AppError('format.broken', `${format.id} could not read "${file.name}": ${detail}`, { name: file.name, detail });
  }
  if (result.kind === 'workspace') {
    const checked = migrateWorkspace(result.workspace);
    if (!checked.ok) {
      throw new AppError('format.broken', `${format.id} returned no valid workspace for "${file.name}"`, {
        name: file.name,
        detail: checked.error.code,
      });
    }
    return { kind: 'workspace', workspace: checked.value };
  }
  return result;
}

export const textOf = (file: DataFile): string => new TextDecoder().decode(file.data).replace(/^﻿/, '');
