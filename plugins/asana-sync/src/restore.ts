import { newId, type DataFile, type ImportResult, type Workspace, type WorkspaceFragment } from '@/plugin-api';
import { applyPull } from './plan';
import { addUser } from './sync';
import { emptyLinks, type AsanaUser, type RemoteProject } from './types';

/** The `format` of the file "Download all projects (backup)" writes (sync.ts `backupAll`). */
export const BACKUP_FORMAT = 'ovaro-asana-backup';

/** What a backup holds: the raw Asana data of every project of one Asana workspace. */
export interface AsanaBackup {
  format: string;
  version: number;
  user?: AsanaUser;
  projects: Omit<RemoteProject, 'me'>[];
}

/** A backup knows itself by its `format`, near the start of the file – no need to read the whole file for that. */
export const isBackup = (file: DataFile): boolean =>
  new RegExp(`"format"\\s*:\\s*"${BACKUP_FORMAT}"`).test(new TextDecoder().decode(file.data.slice(0, 1024)));

const KEYS = ['users', 'customFields', 'tags', 'projects', 'sections', 'tasks', 'stories'] as const;

/**
 * Turns a backup into new projects of the open workspace: each project goes through the same pull a sync does
 * (sections, tasks, subtasks, comments, fields, tags, people), on a copy of the workspace with fresh links; what the
 * copy gained is the fragment. The new projects are copies – not linked to Asana (a sync of them would make new ones).
 */
export function readBackup(backup: AsanaBackup, ws: Workspace): ImportResult {
  if (backup.format !== BACKUP_FORMAT || !Array.isArray(backup.projects)) {
    throw new Error('not an Asana backup of Ovaro');
  }
  const copy = JSON.parse(JSON.stringify(ws)) as Workspace;
  const links = emptyLinks();
  const me: AsanaUser = backup.user ?? { gid: '', name: '' };
  const deps = { newId, now: () => new Date().toISOString(), addUser: addUser(copy) };
  // the backup's account is "me" here; one set of links, so a task in two projects stays one task
  const projectIds = backup.projects.map((project) => applyPull(copy, links, { ...project, me }, deps).projectId);
  for (const id of projectIds) {
    // still says where it came from, but it is no synced project (the sidebar groups only those)
    const source = copy.projects[id]?.source;
    if (source) {
      source.paused = true;
    }
  }
  const fragment: WorkspaceFragment = {};
  for (const key of KEYS) {
    const before = ws[key] as Record<string, unknown>;
    const after = copy[key] as Record<string, unknown>;
    (fragment as Record<string, Record<string, unknown>>)[key] = Object.fromEntries(
      Object.entries(after).filter(([id]) => !(id in before)),
    );
  }
  return { kind: 'fragment', fragment, ...(projectIds[0] ? { projectId: projectIds[0] } : {}) };
}
