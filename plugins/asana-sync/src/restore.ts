import { newId, type DataFile, type ImportResult, type Workspace, type WorkspaceFragment } from '@/plugin-api';
import { applyPull } from './plan';
import { addUser } from './sync';
import { emptyLinks, type AsanaUser, type Gid, type Links, type RemoteProject } from './types';

/** The `format` of the file "Download all projects (backup)" writes (sync.ts `backupAll`). */
export const BACKUP_FORMAT = 'ovaro-asana-backup';

/** What a backup holds: the raw Asana data of every project of one Asana workspace. */
export interface AsanaBackup {
  format: string;
  version: number;
  exportedAt?: string;
  user?: AsanaUser;
  projects: Omit<RemoteProject, 'me'>[];
}

/** A backup knows itself by its `format`, near the start of the file – no need to read the whole file for that. */
export const isBackup = (file: DataFile): boolean =>
  new RegExp(`"format"\\s*:\\s*"${BACKUP_FORMAT}"`).test(new TextDecoder().decode(file.data.slice(0, 1024)));

const KEYS = ['users', 'customFields', 'tags', 'projects', 'sections', 'tasks', 'stories'] as const;

/**
 * Turns a backup into new projects of the open workspace: each project goes through the same pull a sync does
 * (sections, tasks, subtasks, comments, fields, tags, people), on a copy of the workspace; what the copy gained is the
 * fragment. The projects stay connected with Asana: `links` holds the links as at the time of the backup, so the next
 * sync brings only what changed since and creates nothing twice. A project already connected here (`linked`, by gid)
 * comes in as a copy with its sync off – one Asana project never syncs with two here.
 */
export function readBackup(
  backup: AsanaBackup,
  ws: Workspace,
  linked: ReadonlySet<Gid> = new Set(),
): { result: Extract<ImportResult, { kind: 'fragment' }>; links: Links } {
  if (backup.format !== BACKUP_FORMAT || !Array.isArray(backup.projects)) {
    throw new Error('not an Asana backup of Ovaro');
  }
  const copy = JSON.parse(JSON.stringify(ws)) as Workspace;
  const links = emptyLinks();
  const copies = emptyLinks();
  const me: AsanaUser = backup.user ?? { gid: '', name: '' };
  // "synced" when the backup was made: what changed in Asana since then is new for the next sync
  const at = backup.exportedAt ?? new Date().toISOString();
  const deps = { newId, now: () => at, addUser: addUser(copy) };
  // the backup's account is "me" here; one set of links, so a task in two projects stays one task
  const projectIds = backup.projects.map((project) => {
    const taken = linked.has(project.project.gid);
    const { projectId } = applyPull(copy, taken ? copies : links, { ...project, me }, deps);
    const source = copy.projects[projectId]?.source;
    if (taken && source) {
      source.paused = true;
    }
    return projectId;
  });
  const fragment: WorkspaceFragment = {};
  for (const key of KEYS) {
    const before = ws[key] as Record<string, unknown>;
    const after = copy[key] as Record<string, unknown>;
    (fragment as Record<string, Record<string, unknown>>)[key] = Object.fromEntries(
      Object.entries(after).filter(([id]) => !(id in before)),
    );
  }
  return { result: { kind: 'fragment', fragment, ...(projectIds[0] ? { projectId: projectIds[0] } : {}) }, links };
}
