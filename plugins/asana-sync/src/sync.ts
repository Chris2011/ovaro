import { AppError, isRestorable, newId, parseCsv, type Id, type PluginContext, type Task, type Workspace } from '@/plugin-api';
import { createApi, readProject, type AsanaApi } from './api';
import { applyCsvFields, type CsvFieldsOptions, type CsvFieldsResult } from './csvFields';
import {
  addConflict,
  describe,
  type DiffLine,
  diffValue,
  dropConflict,
  fieldLabel,
  keptKeys,
  keysOf,
  mergeConflict,
  mergeOrder,
  openKeys,
  ORDER_KEYS,
  resolveBase,
  same,
  setLocal,
  setValue,
  valueOf,
  type Values,
} from './merge';
import {
  applyPull,
  deletedTasks,
  heldByPause,
  syncIsOn,
  fromColor,
  toColor,
  localChanges,
  localSnapshot,
  plainText,
  projectTree,
  pushedSnapshot,
  rememberNames,
  remoteSnapshot,
  removeTasks,
  taskPayload,
  touchedHere,
  type PullResult,
  type SnapshotKey,
} from './plan';
import { emptyLinks, invert, type Change, type Conflict, type Gid, type Links, type RemoteProject, type Snapshot } from './types';

/** Drops every link of a project deleted here (`links.removed`): itself, its sections and its tasks. */
export function forgetProject(links: Links, projectId: Id): void {
  const r = links.removed[projectId];
  for (const id of r?.taskIds ?? []) {
    delete links.tasks[id];
    delete links.snapshots[id];
    delete links.conflicts[id];
  }
  for (const id of r?.sectionIds ?? []) {
    delete links.sections[id];
    delete links.names[id];
    delete links.conflicts[id];
    delete links.order[`s:${id}`];
  }
  for (const map of [links.projects, links.names, links.conflicts, links.auto, links.syncedAt] as Record<string, unknown>[]) {
    delete map[projectId];
  }
  delete links.order[`p:${projectId}`];
  delete links.removed[projectId];
}

/** Adds the missing `refs` to `list` in their own order: behind the one before it there, else in front of the one after. How many came. */
export function addInOrder(list: string[], refs: string[]): number {
  let added = 0;
  for (const [i, ref] of refs.entries()) {
    if (!list.includes(ref)) {
      const before = refs
        .slice(0, i)
        .reverse()
        .find((r) => list.includes(r));
      const after = refs.slice(i + 1).find((r) => list.includes(r));
      list.splice(before ? list.indexOf(before) + 1 : after ? list.indexOf(after) : list.length, 0, ref);
      added++;
    }
  }
  return added;
}
export interface SyncReport {
  pulled?: PullResult;
  removed: number;
  pushed: { sections: number; created: number; updated: number; comments: number; renamed: number };
  /** What came in from Asana and what went there, value by value (from → to). */
  changes: Change[];
  /** Conflicts found in this run; nothing was overwritten for them. */
  conflicts: number;
}

/** Settings of the connection, kept in the plugin's storage on this device only. */
export interface Connection {
  token: string;
  user?: { gid: Gid; name: string; email?: string };
  workspaces: { gid: Gid; name: string }[];
  workspaceGid?: Gid;
  withComments: boolean;
  /** Every change here to a linked project goes to Asana at once (on by default). */
  livePush: boolean;
}

/** Adds one project's report to a sum (Sync all). */
export function addReport(sum: SyncReport, r: SyncReport): SyncReport {
  return {
    pulled: {
      projectId: '',
      created: (sum.pulled?.created ?? 0) + (r.pulled?.created ?? 0),
      updated: (sum.pulled?.updated ?? 0) + (r.pulled?.updated ?? 0),
      missing: [],
      changes: [],
      conflicts: 0,
    },
    removed: sum.removed + r.removed,
    pushed: {
      sections: sum.pushed.sections + r.pushed.sections,
      created: sum.pushed.created + r.pushed.created,
      updated: sum.pushed.updated + r.pushed.updated,
      comments: sum.pushed.comments + r.pushed.comments,
      renamed: sum.pushed.renamed + r.pushed.renamed,
    },
    changes: [...sum.changes, ...r.changes],
    conflicts: sum.conflicts + r.conflicts,
  };
}

/** A report of a run that changed nothing yet. */
export const emptyReport = (): SyncReport => ({
  removed: 0,
  pushed: { sections: 0, created: 0, updated: 0, comments: 0, renamed: 0 },
  changes: [],
  conflicts: 0,
});

export const emptyConnection = (): Connection => ({ token: '', workspaces: [], withComments: true, livePush: true });

const MY_TASKS = ['myTasks.recentlyAssigned', 'myTasks.doToday', 'myTasks.doNextWeek', 'myTasks.doLater'];

/** A person with My tasks, made inside the pull's mutation (the core's user.create cannot run inside it). */
export const addUser =
  (w: Workspace) =>
  (u: { name: string; email: string }): Id => {
    const id = newId();
    // shortcut: duplicates the core's user.create + addMyTasks; move to a core helper if a second plugin needs it
    const colors = ['purple', 'green', 'orange', 'blue', 'magenta', 'aqua', 'indigo', 'yellow-orange'] as const;
    w.users[id] = {
      id,
      name: u.name,
      email: u.email,
      color: colors[Object.keys(w.users).length % colors.length]!,
      capacity: 40,
      role: 'member',
    };
    const pid = newId();
    const sectionIds = MY_TASKS.map((name) => {
      const sid = newId();
      w.sections[sid] = { id: sid, projectId: pid, name, taskIds: [] };
      return sid;
    });
    w.projects[pid] = {
      id: pid,
      kind: 'my-tasks',
      name: 'myTasks.title',
      color: 'blue',
      icon: 'list',
      ownerId: id,
      memberIds: [id],
      privacy: 'private',
      description: '',
      sectionIds,
      customFieldIds: [],
      views: ['list', 'board', 'calendar', 'files'],
      viewConfigs: {},
      archived: false,
      resources: [],
      baselines: [],
      createdAt: new Date().toISOString(),
    };
    return id;
  };

/**
 * Pull, push and sync of one project, on top of the plugin's commands. Links live per Ovaro workspace in the plugin
 * storage (`links:<workspace id>`); the workspace changes of a pull are one undoable command (`asana-sync.applyPull`).
 */
export function createSync(ctx: PluginContext) {
  const ws = () => ctx.workspace.get() as Workspace;
  const linksKey = () => `links:${ws().id}`;
  const loadLinks = async (): Promise<Links> => ({ ...emptyLinks(), ...(await ctx.storage.get<Links>(linksKey(), emptyLinks())) });
  const saveLinks = (links: Links) => ctx.storage.set(linksKey(), JSON.parse(JSON.stringify(links)));
  const connection = async (): Promise<Connection> => ({
    ...emptyConnection(),
    ...(await ctx.storage.get<Connection>('connection', emptyConnection())),
  });
  const api = async (): Promise<AsanaApi> => {
    const c = await connection();
    if (!c.token) {
      throw new AppError('asana-sync.notConnected', 'Connect Ovaro with Asana first (Settings → Asana sync)');
    }
    return createApi(c.token);
  };

  ctx.commands.register({
    id: 'asana-sync.applyPull',
    title: 'asana-sync.commands.applyPull',
    palette: false,
    remote: false,
    undoable: true,
    run: (p: { remote: RemoteProject; links: Links; removed?: Id[] }) =>
      ctx.services.get('workspace').mutate((w) => {
        const result = applyPull(w, p.links, p.remote, { newId, now: () => new Date().toISOString(), addUser: addUser(w) });
        return result;
      }),
  });
  ctx.commands.register({
    id: 'asana-sync.removeMissing',
    title: 'asana-sync.commands.removeMissing',
    palette: false,
    remote: false,
    undoable: true,
    run: (p: { ids: Id[]; links: Links }) => ctx.services.get('workspace').mutate((w) => removeTasks(w, p.links, p.ids)),
  });

  ctx.commands.register({
    id: 'asana-sync.setLocal',
    title: 'asana-sync.commands.resolve',
    palette: false,
    remote: false,
    undoable: true,
    run: (p: { id: Id; key: string; value: unknown; links: Links }) =>
      ctx.services.get('workspace').mutate((w) => setLocal(w, p.links, p.id, p.key, p.value, new Date().toISOString())),
  });
  ctx.commands.register({
    id: 'asana-sync.markSource',
    title: 'asana-sync.commands.applyPull',
    palette: false,
    remote: false,
    undoable: true,
    run: (p: { projectId: Id; gid: Gid }) =>
      ctx.services.get('workspace').mutate((w) => {
        const project = w.projects[p.projectId];
        if (project) {
          project.source = { app: 'asana', label: 'Asana', id: p.gid, url: `https://app.asana.com/0/${p.gid}` };
        }
      }),
  });

  ctx.commands.register({
    id: 'asana-sync.markPaused',
    title: 'asana-sync.commands.setAuto',
    palette: false,
    remote: false,
    undoable: true,
    run: (p: { projectId: Id; paused: boolean }) =>
      ctx.services.get('workspace').mutate((w) => {
        const source = w.projects[p.projectId]?.source;
        if (source) {
          source.paused = p.paused;
        }
      }),
  });

  ctx.commands.register({
    id: 'asana-sync.applyFavorites',
    title: 'asana-sync.commands.importFavorites',
    palette: false,
    remote: false,
    undoable: true,
    run: (p: { projectIds: Id[] }) =>
      ctx.services.get('workspace').mutate((w) => {
        const refs = p.projectIds.filter((id) => w.projects[id]).map((id) => `project:${id}`);
        return addInOrder(w.favorites, refs);
      }),
  });

  /** Stars the mirrored projects that are starred in Asana (only adds; Ovaro's own favourites stay). */
  async function importFavorites(only?: Gid, given?: Links): Promise<number> {
    const c = await connection();
    if (!c.workspaceGid) {
      return 0;
    }
    const client = await api();
    const [starred, links] = await Promise.all([client.favorites(c.workspaceGid), given ?? loadLinks()]);
    const byGid = Object.fromEntries(Object.entries(links.projects).map(([id, gid]) => [gid, id]));
    const projectIds = starred.filter((s) => !only || s.gid === only).flatMap((s) => (byGid[s.gid] ? [byGid[s.gid]!] : []));
    if (!projectIds.length) {
      return 0;
    }
    const r = await ctx.commands.execute<number>('asana-sync.applyFavorites', { projectIds });
    if (!r.ok) {
      throw r.error;
    }
    return r.value;
  }

  ctx.commands.register({
    id: 'asana-sync.importCsvFields',
    title: 'asana-sync.commands.importCsvFields',
    palette: false,
    undoable: true,
    description:
      'Takes the custom field values (also premium ones) from the text of an Asana project CSV export and writes them into the mirrored tasks, matched by "Task ID" – or, with projectId, by task and parent task name in that project (a copy of the exported one). Columns with the same name become one field; missing fields are created in the field library.',
    params: {
      type: 'object',
      properties: {
        csv: { type: 'string', description: 'Content of the CSV file' },
        projectId: { type: 'string', description: 'Ovaro project to match by task name instead of Task ID' },
        columns: { type: 'array', items: { type: 'string' }, description: 'Only these columns, by name' },
      },
      required: ['csv'],
    },
    run: async (p: { csv: string } & CsvFieldsOptions): Promise<CsvFieldsResult> => {
      const links = await loadLinks();
      return ctx.services.get('workspace').mutate((w) => {
        try {
          return applyCsvFields(w, links, parseCsv(p.csv), newId, { projectId: p.projectId, columns: p.columns });
        } catch (error) {
          throw new AppError('asana-sync.csvNoTaskId', error instanceof Error ? error.message : String(error));
        }
      });
    },
  });

  /** One sync job at a time: two jobs at once would both see a new task as unsent and create it twice in Asana. */
  let queue: Promise<unknown> = Promise.resolve();
  const exclusive = <T>(job: () => Promise<T>): Promise<T> => {
    const next = queue.then(job);
    queue = next.catch(() => undefined);
    return next;
  };

  async function pull(projectGid: Gid, links: Links, report: SyncReport, onProgress?: (n: number) => void): Promise<void> {
    const client = await api();
    const remote = await readProject(client, projectGid, (await connection()).withComments, onProgress);
    const r = await ctx.commands.execute<PullResult>('asana-sync.applyPull', { remote, links });
    if (!r.ok) {
      throw r.error;
    }
    report.pulled = r.value;
    report.changes.push(...r.value.changes);
    report.conflicts += r.value.conflicts;
    // a task missing from the project may only have moved elsewhere: remove it here only when it is gone in Asana –
    // and only when it was not changed here since; otherwise the user decides
    const gone: Id[] = [];
    for (const id of r.value.missing) {
      const gid = links.tasks[id];
      if (!gid || (await client.exists(gid))) {
        continue;
      }
      if (keptKeys(links, id).includes('deletedThere') || touchedHere(ws(), links, id, r.value.projectId)) {
        const task = ws().tasks[id]!;
        report.conflicts += addConflict(links, id, {
          key: 'deletedThere',
          projectId: r.value.projectId,
          name: task.name,
          local: null,
          remote: null,
          localText: task.name,
          remoteText: '—',
          localAt: task.modifiedAt,
          remoteAt: '',
        });
      } else {
        gone.push(id);
        report.changes.push({ dir: 'in', name: ws().tasks[id]?.name ?? '', key: 'deleted', from: ws().tasks[id]?.name ?? '', to: '' });
      }
    }
    if (gone.length) {
      await ctx.commands.execute('asana-sync.removeMissing', { ids: gone, links });
    }
    report.removed += gone.length;
    // a starred project in Asana is a favourite here too (the links of a first pull are not saved yet)
    await importFavorites(projectGid, links).catch(() => 0);
  }

  /** A conflict found right before sending: Asana changed the same value since the last sync. */
  const pushConflict = (links: Links, key: string, projectId: Id, name: string, local: Values, remote: Snapshot, at: string): Conflict => ({
    key,
    projectId,
    name,
    label: fieldLabel(ws(), links, key),
    local: valueOf(local, key),
    remote: valueOf(remote, key),
    localText: describe(ws(), links, key, valueOf(local, key)),
    remoteText: describe(ws(), links, key, valueOf(remote, key)),
    localAt: at,
    remoteAt: remote.remoteModifiedAt,
  });

  /**
   * Sends what changed here. Before a linked task is changed in Asana it is read again: a value that changed there too
   * since the last sync is not sent but becomes a conflict. New things are linked (and the links saved) one by one, so
   * nothing is created twice even when the push stops halfway.
   */
  async function push(projectId: Id, links: Links, report: SyncReport): Promise<void> {
    const client = await api();
    const w = ws();
    const projectGid = links.projects[projectId];
    if (!projectGid) {
      throw new AppError('asana-sync.notLinked', 'This project is not connected with Asana');
    }
    const persist = () => saveLinks(links);
    const plan = localChanges(w, links, projectId);
    const projectTreeIds = new Set(projectTree(w, projectId, links).map((t) => t.id));
    const done = report.pushed;
    for (const r of plan.renamed) {
      const theirs = r.kind === 'project' ? (await client.project(projectGid)).name : (await client.section(links.sections[r.id]!)).name;
      const base = links.names[r.id];
      if (theirs !== base && theirs !== r.name) {
        addConflict(links, r.id, {
          key: r.kind === 'project' ? 'projectName' : 'sectionName',
          projectId,
          name: r.name,
          local: r.name,
          remote: theirs,
          localText: r.name,
          remoteText: theirs,
          localAt: '',
          remoteAt: '',
        });
        report.conflicts++;
        continue;
      }
      if (theirs !== r.name) {
        if (r.kind === 'project') {
          await client.renameProject(projectGid, r.name);
        } else {
          await client.renameSection(links.sections[r.id]!, ctx.i18n.t(r.name));
        }
        report.changes.push({ dir: 'out', name: r.name, key: `${r.kind}Name`, from: base ?? '', to: r.name });
        done.renamed++;
      }
      links.names[r.id] = r.name;
    }
    for (const sid of plan.newSections) {
      const section = w.sections[sid];
      if (section) {
        const name = ctx.i18n.t(section.name);
        links.sections[sid] = (await client.createSection(projectGid, name)).gid;
        links.names[sid] = section.name;
        await persist();
        report.changes.push({ dir: 'out', name, key: 'created', from: '', to: name });
        done.sections++;
      }
    }
    await sendFields(client, links, projectId, projectGid);
    for (const id of plan.newTasks) {
      const task = w.tasks[id];
      if (!task || links.tasks[id]) {
        continue;
      }
      await sendTags(client, links, task, [], []);
      const data = taskPayload(w, links, task, projectId);
      data.notes = plainText(task.notes);
      const parentGid = task.parentId ? links.tasks[task.parentId] : undefined;
      const membership = task.memberships.find((m) => m.projectId === projectId);
      const sectionGid = membership ? links.sections[membership.sectionId] : undefined;
      const created = parentGid
        ? await client.createSubtask(parentGid, data)
        : await client.createTask({
            ...data,
            projects: [projectGid],
            ...(sectionGid ? { memberships: [{ project: projectGid, section: sectionGid }] } : {}),
          });
      links.tasks[id] = created.gid;
      links.snapshots[id] = pushedSnapshot(w, links, task, projectId, created.modified_at ?? '');
      await sendTags(client, links, task, links.snapshots[id].tags ?? [], []);
      await persist();
      report.changes.push({ dir: 'out', name: task.name, key: 'created', from: '', to: task.name });
      done.created++;
    }
    for (const { id, keys, fields } of plan.changed) {
      const task = w.tasks[id];
      const gid = links.tasks[id];
      const base = links.snapshots[id];
      const rt = task && gid ? await client.task(gid) : undefined;
      if (!task || !gid || !base || !rt) {
        continue; // gone in Asana: the next pull sees it
      }
      const theirs = remoteSnapshot(rt, projectGid);
      const local = localSnapshot(w, task, links, projectId);
      const send: string[] = [];
      for (const key of [...keys, ...fields.map((g) => `field:${g}`)]) {
        if (same(valueOf(theirs, key), valueOf(local, key))) {
          setValue(base, key, valueOf(local, key));
        } else if (!same(valueOf(theirs, key), valueOf(base, key))) {
          addConflict(links, id, pushConflict(links, key, projectId, task.name, local, theirs, task.modifiedAt));
          report.conflicts++;
        } else {
          send.push(key);
        }
      }
      // start and due date go together: not one of them while the other is in conflict
      const open = openKeys(links, id);
      const sending = send.filter((k) => !((k === 'dueOn' && open.has('startOn')) || (k === 'startOn' && open.has('dueOn'))));
      if (!sending.length) {
        continue;
      }
      const sendKeys = sending.filter((k) => !k.startsWith('field:')) as SnapshotKey[];
      const data = taskPayload(
        w,
        links,
        task,
        projectId,
        sendKeys,
        sending.filter((k) => k.startsWith('field:')).map((k) => k.slice(6)),
      );
      if (sendKeys.includes('notes')) {
        data.notes = plainText(task.notes);
      }
      let modified = rt.modified_at ?? base.remoteModifiedAt;
      if (Object.keys(data).length) {
        modified = (await client.updateTask(gid, data)).modified_at ?? modified;
      }
      const membership = task.memberships.find((m) => m.projectId === projectId);
      const sectionGid = membership ? links.sections[membership.sectionId] : undefined;
      if (sendKeys.includes('parent')) {
        await client.setParent(gid, local.parent);
        if (!local.parent) {
          await client.addProject(gid, projectGid, sectionGid);
        }
      } else if (sendKeys.includes('section') && sectionGid) {
        await client.moveToSection(sectionGid, gid);
      }
      if (sendKeys.includes('tags')) {
        await sendTags(client, links, task, local.tags ?? [], theirs.tags ?? []);
      }
      if (sendKeys.includes('followers')) {
        const [was, now] = [base.followers ?? [], local.followers ?? []];
        const add = now.filter((g) => !was.includes(g));
        const drop = was.filter((g) => !now.includes(g));
        if (add.length) {
          await client.addFollowers(gid, add);
        }
        if (drop.length) {
          await client.removeFollowers(gid, drop);
        }
      }
      if (sendKeys.includes('dependencies')) {
        // only what changed here: tasks Asana links that Ovaro does not know stay untouched
        const [was, now] = [base.dependencies ?? [], local.dependencies ?? []];
        const add = now.filter((g) => !was.includes(g));
        const drop = was.filter((g) => !now.includes(g));
        if (add.length) {
          await client.addDependencies(gid, add);
        }
        if (drop.length) {
          await client.removeDependencies(gid, drop);
        }
      }
      const after = localSnapshot(w, task, links, projectId);
      for (const key of sending) {
        report.changes.push({
          dir: 'out',
          name: task.name,
          key,
          label: fieldLabel(w, links, key),
          from: describe(w, links, key, valueOf(base, key)),
          to: describe(w, links, key, valueOf(after, key)),
        });
        setValue(base, key, valueOf(after, key));
      }
      base.remoteModifiedAt = modified;
      await persist();
      done.updated++;
    }
    if (plan.meta.color !== undefined || plan.meta.notes !== undefined) {
      const theirs = await client.project(projectGid);
      const data: { color?: string; notes?: string } = {};
      for (const [key, local, remote, value] of [
        ['color', plan.meta.color, toColor(theirs.color), plan.meta.color && fromColor(plan.meta.color)],
        ['notes', plan.meta.notes, theirs.notes ?? '', plan.meta.notes],
      ] as const) {
        if (local === undefined) {
          continue;
        }
        const id = `${projectId}#${key}`;
        if (remote !== links.names[id] && remote !== local) {
          addConflict(links, id, {
            key: key === 'color' ? 'projectColor' : 'projectNotes',
            projectId,
            name: w.projects[projectId]?.name ?? '',
            local,
            remote,
            localText: local,
            remoteText: remote,
            localAt: '',
            remoteAt: '',
          });
          report.conflicts++;
        } else {
          data[key] = value;
          report.changes.push({
            dir: 'out',
            name: w.projects[projectId]?.name ?? '',
            key: `project${key === 'color' ? 'Color' : 'Notes'}`,
            from: links.names[id] ?? '',
            to: local,
          });
          links.names[id] = local;
        }
      }
      if (Object.keys(data).length) {
        await client.updateProject(projectGid, data);
      }
    }
    for (const id of plan.editedComments) {
      const story = w.stories[id];
      try {
        await client.editComment(links.stories[id]!, plainText(story!.text));
        links.names[`story:${id}`] = story!.text;
      } catch {
        // Asana lets only the author edit a comment: it stays as it is there
      }
    }
    // order: read Asana's again, then send only what changed here alone (both → a conflict, nothing moved)
    const gidList = (ids: Id[], map: Record<string, Gid>) => ids.map((id) => map[id]).filter((g): g is Gid => !!g);
    const taskName = (g: Gid) => w.tasks[invert(links.tasks)[g] ?? '']?.name ?? g;
    const reorder = async (
      key: string,
      conflictKey: 'sectionOrder' | 'taskOrder',
      name: string,
      local: Gid[],
      theirs: Gid[],
      place: (g: Gid, at: { before?: Gid; after?: Gid }) => Promise<void>,
      label: (g: Gid) => string,
    ) => {
      const way = mergeOrder(links.order[key], local, theirs);
      const order = local.filter((g) => theirs.includes(g));
      if (way === 'conflict') {
        addConflict(links, key, {
          key: conflictKey,
          projectId,
          name,
          local,
          remote: theirs,
          localText: local.map(label).join(', '),
          remoteText: theirs.map(label).join(', '),
          localAt: '',
          remoteAt: '',
        });
        report.conflicts++;
        return;
      }
      if (way === 'local') {
        for (const [i, g] of order.entries()) {
          await place(g, i ? { after: order[i - 1] } : { before: theirs.find((x) => order.includes(x) && x !== g) });
        }
        report.changes.push({ dir: 'out', name, key: conflictKey, from: '', to: '' });
      }
      links.order[key] = order;
      await persist();
    };
    if (plan.reorder.sections) {
      const theirs = (await client.sections(projectGid)).map((s) => s.gid);
      await reorder(
        `p:${projectId}`,
        'sectionOrder',
        w.projects[projectId]?.name ?? '',
        gidList(w.projects[projectId]?.sectionIds ?? [], links.sections),
        theirs,
        (g, at) =>
          client.placeSection(projectGid, g, at.after ? { after_section: at.after } : at.before ? { before_section: at.before } : {}),
        (g) => w.sections[invert(links.sections)[g] ?? '']?.name ?? g,
      );
    }
    for (const sid of plan.reorder.inSections) {
      const sectionGid = links.sections[sid]!;
      const theirs = await client.sectionTaskGids(sectionGid);
      await reorder(
        `s:${sid}`,
        'taskOrder',
        w.sections[sid]?.name ?? '',
        gidList(w.sections[sid]?.taskIds ?? [], links.tasks),
        theirs,
        (g, at) => client.placeTask(sectionGid, g, at.after ? { insert_after: at.after } : at.before ? { insert_before: at.before } : {}),
        taskName,
      );
    }
    for (const id of plan.reorder.inParents) {
      const parentGid = links.tasks[id]!;
      const theirs = (await client.subtasks(parentGid)).map((t) => t.gid);
      await reorder(
        `t:${id}`,
        'taskOrder',
        w.tasks[id]?.name ?? '',
        gidList(w.tasks[id]?.subtaskIds ?? [], links.tasks),
        theirs,
        (g, at) => client.setParent(g, parentGid, at.after ? { insert_after: at.after } : at.before ? { insert_before: at.before } : {}),
        taskName,
      );
    }
    // attachments: new ones here go to Asana (a stored file as upload, a web link as link), deleted ones are deleted there
    for (const a of Object.values(w.attachments)) {
      const taskGid = a.target.type === 'task' ? links.tasks[a.target.id] : undefined;
      if (!taskGid || links.attachments[a.id] || !a.url || !w.tasks[a.target.id] || !projectTreeIds.has(a.target.id)) {
        continue;
      }
      // a file of Ovaro's own storage goes as a file, a web link as a link
      const file = /^(data:|blob:|\/)/.test(a.url) ? await (await fetch(a.url)).blob() : undefined;
      if (file && file.size > 100 * 1024 * 1024) {
        continue; // Asana takes files up to 100 MB
      }
      links.attachments[a.id] = (await client.attach(taskGid, { name: a.name, ...(file ? { file } : { url: a.url }) })).gid;
      await persist();
      report.changes.push({ dir: 'out', name: a.name, key: 'created', from: '', to: a.name });
    }
    for (const id of Object.keys(links.attachments).filter((x) => !w.attachments[x])) {
      await client.deleteAttachment(links.attachments[id]!);
      delete links.attachments[id];
      await persist();
    }
    // comments deleted here (Asana lets only their author delete them)
    for (const id of Object.keys(links.stories).filter((x) => !w.stories[x])) {
      try {
        await client.deleteComment(links.stories[id]!);
        delete links.stories[id];
        delete links.names[`story:${id}`];
      } catch {
        // not mine in Asana: it stays there
      }
    }
    for (const id of plan.newComments) {
      const story = w.stories[id];
      const gid = story ? links.tasks[story.target.id] : undefined;
      if (story && gid) {
        links.stories[id] = (await client.comment(gid, plainText(story.text))).gid;
        links.names[`story:${id}`] = story.text;
        await persist();
        done.comments++;
      }
    }
    rememberNames(w, links, projectId);
    links.syncedAt[projectId] = new Date().toISOString();
  }

  /**
   * Fields and options made here go to Asana before the tasks that use them: a new field is created in the workspace and
   * added to the project, a new option is added to its field. Asana may refuse custom fields on a free plan; such a
   * field stays here only, and its values are not sent.
   */
  async function sendFields(client: AsanaApi, links: Links, projectId: Id, projectGid: Gid): Promise<void> {
    const w = ws();
    const c = await connection();
    const COLORS = [
      'red',
      'orange',
      'yellow-orange',
      'yellow',
      'yellow-green',
      'green',
      'blue-green',
      'aqua',
      'blue',
      'indigo',
      'purple',
      'magenta',
      'hot-pink',
      'pink',
      'cool-gray',
    ];
    const color = (col: string) => (COLORS.includes(col) ? col : 'none');
    for (const fid of w.projects[projectId]?.customFieldIds ?? []) {
      const field = w.customFields[fid];
      // a field Asana refused once is not asked for again (e.g. CSV-imported premium fields on a free plan)
      if (!field || !['text', 'number', 'enum', 'multi_enum', 'date', 'people'].includes(field.type) || links.names[`refused:${fid}`]) {
        continue;
      }
      try {
        if (!links.fields[fid]) {
          if (!c.workspaceGid) {
            continue;
          }
          const options = field.options.filter((o) => o.enabled);
          const created = await client.createField(c.workspaceGid, {
            name: field.name,
            resource_subtype: field.type,
            ...(options.length ? { enum_options: options.map((o) => ({ name: o.name, color: color(o.color) })) } : {}),
            ...(field.type === 'number' ? { precision: field.precision ?? 0 } : {}),
          });
          links.fields[fid] = created.gid;
          for (const o of created.enum_options ?? []) {
            const mine = options.find((x) => x.name === o.name && !links.options[x.id]);
            if (mine) {
              links.options[mine.id] = o.gid;
            }
          }
          await client.addFieldToProject(projectGid, created.gid);
        } else {
          for (const o of field.options.filter((x) => x.enabled && !links.options[x.id])) {
            links.options[o.id] = (await client.createOption(links.fields[fid]!, { name: o.name, color: color(o.color) })).gid;
          }
        }
        await saveLinks(links);
      } catch {
        // e.g. 402 on a free plan: the field stays in Ovaro only
        links.names[`refused:${fid}`] = '1';
        await saveLinks(links);
      }
    }
  }

  /** Adds and removes tags in Asana to match the task here; tags made here are created in the workspace first. */
  async function sendTags(client: AsanaApi, links: Links, task: Task, wanted: Gid[], theirs: Gid[]): Promise<void> {
    const c = await connection();
    for (const tagId of task.tagIds) {
      const tag = ws().tags[tagId];
      if (tag && !links.tags[tagId] && c.workspaceGid) {
        links.tags[tagId] = (await client.createTag(c.workspaceGid, tag.name)).gid;
      }
    }
    const want = new Set(wanted.map((g) => (g.startsWith('local:') ? (links.tags[g.slice(6)] ?? '') : g)).filter(Boolean));
    const gid = links.tasks[task.id];
    if (!gid) {
      return;
    }
    for (const tag of want) {
      if (!theirs.includes(tag)) {
        await client.addTag(gid, tag);
      }
    }
    for (const tag of theirs) {
      if (!want.has(tag)) {
        await client.removeTag(gid, tag);
      }
    }
  }

  /**
   * Tasks deleted here are deleted in Asana – but only when nobody changed them there since the last sync (checked
   * for the task and its subtasks). Otherwise the deletion waits for the user as a conflict. A task that can still be
   * brought back (30 seconds) waits too: in Asana a deletion cannot be taken back with its comments.
   */
  async function pushDeletions(links: Links, report: SyncReport, manual?: Id): Promise<void> {
    const w = ws();
    const idOf = invert(links.tasks);
    // the subtasks of a task whose deletion waits for the user (or is kept here only) wait with it
    const waits = (id: Id): boolean => {
      let at: Id | undefined = id;
      for (let i = 0; at && i < 60; i++) {
        if (openKeys(links, at).has('deleted')) {
          return true;
        }
        at = idOf[links.snapshots[at]?.parent ?? ''];
      }
      return false;
    };
    // the tasks of a deleted project go with it (or stay in Asana): `pushProjectDeletions`
    const ofProjects = new Set(Object.values(links.removed).flatMap((r) => r.taskIds));
    const gone = Object.keys(links.tasks).filter(
      // an Ovaro before 0.8.0 does not know `isRestorable`
      (id) => !w.tasks[id] && !isRestorable?.(id) && !ofProjects.has(id) && !waits(id) && !heldByPause(w, links, id, manual),
    );
    if (!gone.length) {
      return;
    }
    const roots = gone.filter((id) => {
      const parent = links.snapshots[id]?.parent;
      return !(parent && gone.includes(idOf[parent] ?? ''));
    });
    const client = await api();
    for (const { gid, drop } of deletedTasks(w, links, roots)) {
      const rootId = idOf[gid]!;
      const base = links.snapshots[rootId];
      let changedThere: { at: string } | undefined;
      for (const id of drop) {
        const snapshot = links.snapshots[id];
        const rt = snapshot ? await client.task(links.tasks[id]!) : undefined;
        if (!snapshot || !rt) {
          continue;
        }
        const theirs = remoteSnapshot(rt, '');
        if (
          keysOf(snapshot, theirs).some(
            (k) => k !== 'section' && valueOf(snapshot, k) !== undefined && !same(valueOf(snapshot, k), valueOf(theirs, k)),
          )
        ) {
          changedThere = { at: rt.modified_at ?? '' };
          break;
        }
      }
      if (changedThere) {
        addConflict(links, rootId, {
          key: 'deleted',
          projectId: '',
          name: base?.name ?? '',
          local: null,
          remote: null,
          localText: '—',
          remoteText: base?.name ?? '',
          localAt: '',
          remoteAt: changedThere.at,
        });
        report.conflicts++;
        continue;
      }
      await client.deleteTask(gid);
      for (const id of drop) {
        delete links.tasks[id];
        delete links.snapshots[id];
        delete links.conflicts[id];
      }
      await saveLinks(links);
      report.changes.push({ dir: 'out', name: base?.name ?? '', key: 'deleted', from: base?.name ?? '', to: '' });
    }
  }

  /** Notes a linked project deleted here; what happens in Asana waits until it can no longer be brought back. */
  const recordRemoved = (projectId: Id, r: Links['removed'][string]): Promise<void> =>
    exclusive(async () => {
      const links = await loadLinks();
      if (links.projects[projectId]) {
        links.removed[projectId] = r;
        await saveLinks(links);
      }
    });

  /**
   * Linked projects deleted here, 30 seconds on: with `original` the project is deleted in Asana, its tasks with it;
   * without, only its links go and Asana keeps everything. A project brought back keeps its links.
   */
  async function pushProjectDeletions(links: Links, report: SyncReport): Promise<void> {
    for (const [projectId, r] of Object.entries(links.removed)) {
      const gid = links.projects[projectId];
      if (ws().projects[projectId] || !gid) {
        delete links.removed[projectId];
        continue;
      }
      if (isRestorable?.(projectId)) {
        continue;
      }
      if (r.original) {
        await (await api()).deleteProject(gid);
        const name = links.names[projectId] ?? '';
        report.changes.push({ dir: 'out', name, key: 'deleted', from: name, to: '', project: name });
      }
      forgetProject(links, projectId);
      await saveLinks(links);
    }
  }

  /** Sections deleted here are deleted in Asana once they are empty there (their tasks were moved by the push). */
  async function pushSectionDeletions(links: Links, report: SyncReport, manual?: Id): Promise<void> {
    // the sections of a deleted project go with it (or stay in Asana)
    const ofProjects = new Set(Object.values(links.removed).flatMap((r) => r.sectionIds));
    // those of projects whose sync is off wait
    const waiting = new Set(
      Object.keys(links.projects)
        .filter((id) => id !== manual && !syncIsOn(ws(), links, id))
        .flatMap((id) => links.order[`p:${id}`] ?? []),
    );
    const gone = Object.keys(links.sections).filter((id) => !ws().sections[id] && !ofProjects.has(id) && !waiting.has(links.sections[id]!));
    if (!gone.length) {
      return;
    }
    const client = await api();
    for (const id of gone) {
      const gid = links.sections[id]!;
      try {
        if (!(await client.sectionIsEmpty(gid))) {
          continue; // tasks still there (added in Asana): the next sync moves them first
        }
        await client.deleteSection(gid);
      } catch {
        continue; // e.g. the last section of a project: Asana keeps it, so does the link
      }
      report.changes.push({ dir: 'out', name: links.names[id] ?? '', key: 'deleted', from: links.names[id] ?? '', to: '' });
      delete links.sections[id];
      delete links.names[id];
      delete links.conflicts[id];
      await saveLinks(links);
    }
  }

  /** Names the project on the changes from `from` on (the report lists the changes of several projects). */
  const inProject = (report: SyncReport, projectId: Id, from: number) => {
    const project = ws().projects[projectId]?.name ?? '';
    report.changes.slice(from).forEach((c) => (c.project ??= project));
  };

  /**
   * Sends what changed here right away: deletions (when Asana did not change those tasks), then each changed linked
   * project, then deleted sections. Projects that are not linked or have their sync off are skipped.
   */
  const pushLive = (projectIds: Id[]): Promise<SyncReport> =>
    exclusive(async () => {
      const links = await loadLinks();
      const report = emptyReport();
      try {
        await pushDeletions(links, report);
        await pushProjectDeletions(links, report);
        for (const projectId of projectIds.filter((id) => links.projects[id] && ws().projects[id] && syncIsOn(ws(), links, id))) {
          const from = report.changes.length;
          await push(projectId, links, report);
          inProject(report, projectId, from);
        }
        await pushSectionDeletions(links, report);
        return report;
      } finally {
        await saveLinks(links);
      }
    });

  /** Names of linked projects as they are now count as synced where links from before did not keep them. */
  async function rememberAllNames(): Promise<void> {
    const links = await loadLinks();
    const changed = Object.keys(links.projects)
      .map((id) => rememberNames(ws(), links, id))
      .some(Boolean);
    if (changed) {
      await saveLinks(links);
    }
  }

  /** The name of a task or section in an order (by its gid). */
  const nameOfGid = (w: Workspace, links: Links, key: string, gid: Gid): string => {
    const [map, of] = key === 'sectionOrder' ? [links.sections, w.sections] : [links.tasks, w.tasks];
    const id = Object.keys(map).find((x) => map[x] === gid);
    return (id && of[id]?.name) || gid;
  };

  /** What a single value can be set to: the linked sections of the project, the linked people (dates take any date). */
  const choicesOf = (w: Workspace, links: Links, key: string, projectId: Id): { value: Gid; label: string }[] | undefined => {
    if (key === 'section') {
      return (w.projects[projectId]?.sectionIds ?? [])
        .filter((id) => links.sections[id] && w.sections[id])
        .map((id) => ({ value: links.sections[id]!, label: w.sections[id]!.name }));
    }
    if (key === 'assignee') {
      return Object.entries(links.users)
        .filter(([id]) => w.users[id])
        .map(([id, gid]) => ({ value: gid, label: w.users[id]!.name }))
        .sort((x, y) => x.label.localeCompare(y.label));
    }
    return undefined;
  };

  /**
   * Every open conflict, with the id of the thing it belongs to, its project's name and – where both sides can be
   * merged – the merged value; where the user chooses between two single values, what there is to choose from.
   */
  async function conflicts(): Promise<
    (Conflict & {
      id: Id;
      project: string;
      merged?: {
        value: unknown;
        text: string;
        clean: boolean;
        choose?: boolean;
        choices?: { value: Gid; label: string }[];
        diff?: DiffLine[];
      };
      /** Each side as a list, marked against the last sync. */
      localDiff: DiffLine[];
      remoteDiff: DiffLine[];
    })[]
  > {
    const links = await loadLinks();
    const w = ws();
    return Object.entries(links.conflicts).flatMap(([id, list]) =>
      list.map((c) => {
        // a conflict keeps the base (both sides at the last sync) in the snapshot
        const order = ORDER_KEYS.includes(c.key);
        // an order's base is the order at the last sync; any other value's is in the snapshot
        const base = order ? links.order[id] : valueOf(links.snapshots[id], c.key);
        const merged = mergeConflict(c.key, base, c.local, c.remote);
        const name = (v: unknown) =>
          order ? ((v ?? []) as Gid[]).map((g) => nameOfGid(w, links, c.key, g)).join(', ') : describe(w, links, c.key, v);
        const diff = (v: unknown) => diffValue(c.key, base, v, name);
        const choices = merged?.choose ? choicesOf(w, links, c.key, c.projectId) : undefined;
        return {
          ...c,
          id,
          project: w.projects[c.projectId]?.name ?? '',
          localDiff: diff(c.local),
          remoteDiff: diff(c.remote),
          ...(merged ? { merged: { ...merged, text: name(merged.value), diff: diff(merged.value), ...(choices ? { choices } : {}) } } : {}),
        };
      }),
    );
  }

  /**
   * Settles a conflict: `ovaro` sends the value here to Asana, `asana` takes Asana's; `here` keeps Ovaro's in Ovaro
   * only – both sides stay as they are, and it can still be synced later; `ignore` does the same and never asks again,
   * whatever Asana changes. For a task deleted here and changed in Asana, `ovaro` deletes it in Asana too and `asana`
   * brings it back; for a task deleted in Asana and changed here, `ovaro` makes it anew in Asana and `asana` removes it
   * here. Then the project is synced.
   */
  async function resolve(
    id: Id,
    key: string,
    keep: 'here' | 'ignore' | 'ovaro' | 'asana' | 'merge',
    value?: unknown,
  ): Promise<SyncReport | undefined> {
    const projectId = await exclusive(async () => {
      const links = await loadLinks();
      const conflict = links.conflicts[id]?.find((c) => c.key === key);
      if (!conflict) {
        return undefined;
      }
      if (keep === 'here' || keep === 'ignore') {
        conflict.kept = true;
        conflict.ignored = keep === 'ignore';
        await saveLinks(links);
        return undefined;
      }
      if (key === 'deleted') {
        const drop = deletedTasks(ws(), links, [id])[0]?.drop ?? [id];
        if (keep === 'ovaro' && links.tasks[id]) {
          await (await api()).deleteTask(links.tasks[id]);
        }
        for (const x of drop) {
          delete links.tasks[x];
          delete links.snapshots[x];
          delete links.conflicts[x];
        }
      } else if (key === 'deletedThere') {
        dropConflict(links, id, key);
        if (keep === 'ovaro') {
          const unlink = (x: Id) => {
            delete links.tasks[x];
            delete links.snapshots[x];
            ws().tasks[x]?.subtaskIds.forEach(unlink);
          };
          unlink(id);
        } else {
          await ctx.commands.execute('asana-sync.removeMissing', { ids: [id], links });
        }
      } else if (keep === 'merge') {
        // the merged value goes here first; then it counts as changed here, and the push sends it to Asana
        const set = await ctx.commands.execute<boolean>('asana-sync.setLocal', { id, key, value, links });
        if (!set.ok || !set.value) {
          throw new AppError('asana-sync.cannotMerge', 'This value cannot be set here', { name: conflict.name });
        }
        resolveBase(links, id, conflict, 'ovaro');
      } else {
        resolveBase(links, id, conflict, keep);
      }
      await saveLinks(links);
      return conflict.projectId;
    });
    return projectId && ws().projects[projectId] ? syncProject(projectId) : undefined;
  }

  /** Deletions, pull (merge), push, deleted sections – in this order, so nothing from here is lost or sent blind. */
  function syncProject(projectId: Id, onProgress?: (n: number) => void): Promise<SyncReport> {
    return exclusive(async () => {
      const links = await loadLinks();
      const gid = links.projects[projectId];
      if (!gid) {
        throw new AppError('asana-sync.notLinked', 'This project is not connected with Asana');
      }
      const report = emptyReport();
      try {
        await pushDeletions(links, report, projectId);
        await pushProjectDeletions(links, report);
        const from = report.changes.length;
        await pull(gid, links, report, onProgress);
        await push(projectId, links, report);
        inProject(report, projectId, from);
        await pushSectionDeletions(links, report, projectId);
        return report;
      } finally {
        await saveLinks(links);
      }
    });
  }

  return {
    connection,
    saveConnection: (c: Connection) => ctx.storage.set('connection', JSON.parse(JSON.stringify(c))),
    loadLinks,
    saveLinks,
    /** Adds the links of a restored backup; a link this workspace has already stays. */
    mergeLinks: (added: Links) =>
      exclusive(async () => {
        const links = await loadLinks();
        for (const key of Object.keys(added) as (keyof Links)[]) {
          (links as unknown as Record<string, object>)[key] = { ...added[key], ...links[key] };
        }
        await saveLinks(links);
      }),
    importFavorites: () => importFavorites(),
    recordRemoved,
    pushLive,
    rememberAllNames,
    conflicts,
    resolve,
    api,
    /** Whether a project syncs by itself; in line with the syncs, which keep the links in memory while they run. */
    setAuto: (projectId: Id, on: boolean): Promise<void> =>
      exclusive(async () => {
        const links = await loadLinks();
        links.auto[projectId] = on;
        await saveLinks(links);
      }),
    /** Mirrors an Asana project into Ovaro (first time) or brings its changes over (merged, see merge.ts). */
    pullProject: (projectGid: Gid, onProgress?: (n: number) => void): Promise<SyncReport> =>
      exclusive(async () => {
        const links = await loadLinks();
        const report = emptyReport();
        try {
          await pull(projectGid, links, report, onProgress);
          return report;
        } finally {
          await saveLinks(links);
        }
      }),
    syncProject,
    /**
     * Reads every project of the chosen workspace (sections, tasks with all subtasks, comments when chosen) and returns
     * one JSON backup – the raw Asana data, so it stays complete even for things Ovaro does not show.
     */
    async backupAll(
      onProgress: (done: number, total: number, name: string) => void,
    ): Promise<{ file: Blob; name: string; projects: number; tasks: number }> {
      const c = await connection();
      if (!c.workspaceGid) {
        throw new AppError('asana-sync.noWorkspace', 'Choose an Asana workspace first');
      }
      const client = await api();
      const projects = await client.projects(c.workspaceGid);
      const out: Omit<RemoteProject, 'me'>[] = [];
      for (const [i, p] of projects.entries()) {
        onProgress(i, projects.length, p.name);
        const { me: _me, ...data } = await readProject(client, p.gid, c.withComments);
        out.push(data);
      }
      onProgress(projects.length, projects.length, '');
      const workspace = c.workspaces.find((w) => w.gid === c.workspaceGid);
      const exportedAt = new Date().toISOString();
      // all fields (labels) and tags of the workspace, also premium ones no project shows any more
      const tryRead = async <T>(read: () => Promise<T>): Promise<{ data?: T; error?: string }> => {
        try {
          return { data: await read() };
        } catch (error) {
          return { error: error instanceof Error ? error.message : String(error) };
        }
      };
      const [customFields, tags] = await Promise.all([
        tryRead(() => client.workspaceFields(c.workspaceGid!)),
        tryRead(() => client.tags(c.workspaceGid!)),
      ]);
      const backup = {
        app: 'asana',
        format: 'ovaro-asana-backup',
        version: 2,
        exportedAt,
        workspace,
        user: c.user,
        customFields: customFields.data ?? [],
        customFieldsError: customFields.error,
        tags: tags.data ?? [],
        tagsError: tags.error,
        projects: out,
      };
      const safe = (workspace?.name ?? 'asana').replace(/[\\/:*?"<>|]+/g, '-');
      return {
        file: new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }),
        name: `asana-backup-${safe}-${exportedAt.slice(0, 10)}.json`,
        projects: out.length,
        tasks: out.reduce((n, p) => n + p.tasks.length, 0),
      };
    },
    /** Creates the Ovaro project in Asana (in the chosen workspace) and pushes everything. */
    publishProject: (projectId: Id): Promise<SyncReport> =>
      exclusive(async () => {
        const c = await connection();
        const links = await loadLinks();
        const project = ws().projects[projectId];
        if (!project || !c.workspaceGid) {
          throw new AppError('asana-sync.noWorkspace', 'Choose an Asana workspace first');
        }
        if (!links.projects[projectId]) {
          const created = await (await api()).createProject(c.workspaceGid, project.name, fromColor(project.color));
          links.projects[projectId] = created.gid;
          links.names[projectId] = project.name;
          await saveLinks(links);
          await ctx.commands.execute('asana-sync.markSource', { projectId, gid: created.gid });
          links.users[ws().meId] = c.user?.gid ?? links.users[ws().meId] ?? '';
        }
        const report = emptyReport();
        try {
          await push(projectId, links, report);
          return report;
        } finally {
          await saveLinks(links);
        }
      }),
  };
}

export type Sync = ReturnType<typeof createSync>;
