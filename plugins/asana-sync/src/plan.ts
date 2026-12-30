import type { Color, CustomField, CustomFieldType, FieldValue, Id, Project, Section, Task, User, Workspace } from '@/plugin-api';
import {
  addConflict,
  describe,
  dropConflict,
  fieldLabel,
  keptKeys,
  keysOf,
  merge,
  mergeOrder,
  openKeys,
  same,
  setConflicts,
  valueOf,
  type Values,
} from './merge';
import {
  invert,
  type AsanaCustomFieldValue,
  type AsanaTask,
  type Change,
  type Conflict,
  type Gid,
  type Links,
  type RemoteProject,
  type Snapshot,
} from './types';

/**
 * The sync's logic as plain functions over the workspace document and the links (tested without network):
 *
 * - `applyPull` writes a project read from Asana into the workspace: new things are created; linked things are merged
 *   value by value against the last sync (merge.ts) – only what changed in Asana alone is taken, a change here stays
 *   for the push, and what changed on both sides becomes a conflict for the user. Nothing is overwritten silently.
 * - `localChanges` lists what changed here since the last sync, for the push.
 */

const ASANA_COLORS: Record<string, Color> = {
  red: 'red',
  orange: 'orange',
  'yellow-orange': 'yellow-orange',
  yellow: 'yellow',
  'yellow-green': 'yellow-green',
  green: 'green',
  'blue-green': 'blue-green',
  teal: 'blue-green',
  aqua: 'aqua',
  blue: 'blue',
  indigo: 'indigo',
  purple: 'purple',
  magenta: 'magenta',
  'hot-pink': 'hot-pink',
  pink: 'pink',
  'cool-gray': 'cool-gray',
  'warm-gray': 'cool-gray',
  none: 'none',
};

/** Asana colour names ("dark-blue", "light-green", "warm-gray" …) → Ovaro's label colours. */
export function toColor(asana: string | null | undefined): Color {
  if (!asana) {
    return 'none';
  }
  const base = asana.replace(/^(dark|light)-/, '');
  return ASANA_COLORS[base] ?? ASANA_COLORS[asana] ?? 'cool-gray';
}

/** Ovaro colour → an Asana project colour name. */
export function fromColor(color: Color): string {
  const map: Partial<Record<Color, string>> = {
    red: 'dark-red',
    orange: 'dark-orange',
    yellow: 'light-yellow',
    green: 'dark-green',
    'blue-green': 'dark-teal',
    aqua: 'light-teal',
    blue: 'dark-blue',
    indigo: 'dark-purple',
    purple: 'light-purple',
    magenta: 'dark-pink',
    'hot-pink': 'light-pink',
    pink: 'light-pink',
    'cool-gray': 'dark-warm-gray',
  };
  return map[color] ?? 'light-blue';
}

const FIELD_TYPES: Record<string, CustomFieldType> = {
  text: 'text',
  number: 'number',
  enum: 'enum',
  multi_enum: 'multi_enum',
  date: 'date',
  people: 'people',
};

/** A remote custom field value in Ovaro's terms (option and people ids already mapped). */
function fieldValue(cf: AsanaCustomFieldValue, options: Record<Gid, Id>, users: Record<Gid, Id>): FieldValue {
  switch (cf.resource_subtype ?? cf.type) {
    case 'text':
      return cf.text_value || null;
    case 'number':
      return cf.number_value ?? null;
    case 'enum':
      return cf.enum_value ? (options[cf.enum_value.gid] ?? null) : null;
    case 'multi_enum':
      return cf.multi_enum_values?.length ? cf.multi_enum_values.map((o) => options[o.gid]).filter((x): x is Id => !!x) : null;
    case 'date':
      return cf.date_value?.date ?? null;
    case 'people':
      return cf.people_value?.length ? cf.people_value.map((u) => users[u.gid]).filter((x): x is Id => !!x) : null;
    default:
      return cf.display_value || null;
  }
}

/** A remote field value as gids, normalised (empty → null) so both sides compare equal. */
function remoteFieldGids(cf: AsanaCustomFieldValue): unknown {
  switch (cf.resource_subtype ?? cf.type) {
    case 'text':
      return cf.text_value || null;
    case 'number':
      return cf.number_value ?? null;
    case 'enum':
      return cf.enum_value?.gid ?? null;
    case 'multi_enum':
      return cf.multi_enum_values?.length ? cf.multi_enum_values.map((o) => o.gid) : null;
    case 'date':
      return cf.date_value?.date ?? null;
    case 'people':
      return cf.people_value?.length ? cf.people_value.map((u) => u.gid) : null;
    default:
      return cf.display_value || null;
  }
}

/** The values a task has in Asana, in snapshot form (fields without a value are left out). */
export function remoteSnapshot(t: AsanaTask, projectGid: Gid): Snapshot {
  const fields: Record<Gid, unknown> = {};
  for (const cf of t.custom_fields ?? []) {
    const v = remoteFieldGids(cf);
    if (v != null) {
      fields[cf.gid] = v;
    }
  }
  return {
    name: t.name,
    notes: t.notes ?? '',
    completed: t.completed,
    dueOn: t.due_on ?? null,
    startOn: t.start_on ?? null,
    assignee: t.assignee?.gid ?? null,
    tags: (t.tags ?? []).map((x) => x.gid).sort(),
    dependencies: (t.dependencies ?? []).map((x) => x.gid).sort(),
    followers: (t.followers ?? []).map((x) => x.gid).sort(),
    liked: !!t.liked,
    section: t.parent ? null : (t.memberships?.find((m) => m.project?.gid === projectGid)?.section?.gid ?? null),
    parent: t.parent?.gid ?? null,
    fields,
    remoteModifiedAt: t.modified_at ?? '',
  };
}

/** The values a task has in Ovaro, in snapshot form (ids mapped to gids; unlinked ones become null). */
export function localSnapshot(ws: Workspace, task: Task, links: Links, projectId: Id): Values {
  const fields: Record<Gid, unknown> = {};
  for (const [fieldId, gid] of Object.entries(links.fields)) {
    const field = ws.customFields[fieldId];
    const v = task.values[fieldId];
    if (!field) {
      continue;
    }
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) {
      continue;
    }
    fields[gid] =
      field.type === 'enum'
        ? (links.options[v as Id] ?? null)
        : field.type === 'multi_enum'
          ? (v as Id[]).map((o) => links.options[o]).filter(Boolean)
          : field.type === 'people'
            ? (v as Id[]).map((u) => links.users[u]).filter(Boolean)
            : v;
  }
  const membership = task.memberships.find((m) => m.projectId === projectId);
  return {
    name: task.name,
    notes: task.notes,
    completed: task.completed,
    dueOn: task.dueOn ?? null,
    startOn: task.startOn ?? null,
    assignee: task.assigneeId ? (links.users[task.assigneeId] ?? null) : null,
    // a tag made here has no gid yet: `local:<id>` until the push creates it in Asana
    tags: task.tagIds.map((id) => links.tags[id] ?? `local:${id}`).sort(),
    // a task waited on that Asana does not know yet is left out until the push links it
    dependencies: task.dependencyIds
      .map((id) => links.tasks[id])
      .filter((g): g is Gid => !!g)
      .sort(),
    // people who are only profiles here (no Asana account) are left out
    followers: task.followerIds
      .map((id) => links.users[id])
      .filter((g): g is Gid => !!g)
      .sort(),
    liked: task.likes.includes(ws.meId),
    section: task.parentId ? null : membership ? (links.sections[membership.sectionId] ?? null) : null,
    parent: task.parentId ? (links.tasks[task.parentId] ?? null) : null,
    fields,
  };
}

export type SnapshotKey =
  | 'name'
  | 'notes'
  | 'completed'
  | 'dueOn'
  | 'startOn'
  | 'assignee'
  | 'section'
  | 'parent'
  | 'tags'
  | 'dependencies'
  | 'followers'
  | 'liked';

/**
 * The tasks of an Ovaro project: its top-level tasks and all their subtasks, parents before children. With `links`
 * without those deleted in Asana that wait for the user or are kept here only: nothing about them can be sent.
 */
export function projectTree(ws: Workspace, projectId: Id, links?: Links): Task[] {
  const project = ws.projects[projectId];
  const out: Task[] = [];
  const walk = (t: Task | undefined) => {
    if (t && !out.includes(t) && !(links && openKeys(links, t.id).has('deletedThere'))) {
      out.push(t);
      t.subtaskIds.forEach((id) => walk(ws.tasks[id]));
    }
  };
  for (const sid of project?.sectionIds ?? []) {
    ws.sections[sid]?.taskIds.forEach((id) => walk(ws.tasks[id]));
  }
  return out;
}

export interface PullResult {
  projectId: Id;
  created: number;
  updated: number;
  /** Linked tasks no longer in the project in Asana (deleted there or moved away). */
  missing: Id[];
  /** What this pull brought in from Asana, for the report. */
  changes: Change[];
  /** Conflicts found (both sides changed the same thing); they wait for the user. */
  conflicts: number;
}

export interface PullDeps {
  newId(): Id;
  now(): string;
  /** Creates a person with My tasks (the core's `user.create`); returns the id. Called inside the same undo step. */
  addUser(user: { name: string; email: string }): Id;
}

/** My tasks placement for a task newly assigned during a pull (the core does the same in `task.update`). */
function placeInMyTasks(ws: Workspace, task: Task): void {
  if (!task.assigneeId || task.parentId) {
    return;
  }
  const mine = Object.values(ws.projects).find((p) => p.kind === 'my-tasks' && p.ownerId === task.assigneeId);
  if (!mine || mine.sectionIds.some((s) => ws.sections[s]?.taskIds.includes(task.id))) {
    return;
  }
  ws.sections[mine.sectionIds[0]!]?.taskIds.unshift(task.id);
}

function removeFromMyTasks(ws: Workspace, taskId: Id): void {
  for (const p of Object.values(ws.projects)) {
    if (p.kind === 'my-tasks') {
      for (const s of p.sectionIds) {
        const section = ws.sections[s];
        if (section) {
          section.taskIds = section.taskIds.filter((id) => id !== taskId);
        }
      }
    }
  }
}

/**
 * Writes a project read from Asana into the workspace and updates the links. Mutates `ws` and `links`. Linked tasks,
 * sections and the project name are merged value by value (merge.ts): a value changed in Asana alone is taken, one
 * changed here alone stays for the push, one changed on both sides becomes a conflict in `links.conflicts`.
 * Tasks and sections deleted here are not brought back – the push deletes them in Asana (or asks first).
 */
export function applyPull(ws: Workspace, links: Links, remote: RemoteProject, deps: PullDeps): PullResult {
  const now = deps.now();
  const pgid = remote.project.gid;
  const projectIds = invert(links.projects);
  let projectId = projectIds[pgid];
  const result: PullResult = { projectId: '', created: 0, updated: 0, missing: [], changes: [], conflicts: 0 };

  // people: Asana me = Ovaro me; others by link, then by email, else new
  const userIds = invert(links.users);
  links.users[ws.meId] = remote.me.gid;
  userIds[remote.me.gid] = ws.meId;
  const me = ws.users[ws.meId];
  if (me && (me.name === 'Me' || !me.email)) {
    me.name = remote.me.name || me.name;
    me.email = remote.me.email ?? me.email;
  }
  const userOf = (u: { gid: Gid; name?: string; email?: string } | null | undefined): Id | undefined => {
    if (!u) {
      return undefined;
    }
    if (userIds[u.gid] && ws.users[userIds[u.gid]!]) {
      return userIds[u.gid];
    }
    const byMail = u.email
      ? Object.values(ws.users).find((x: User) => x.email && x.email.toLowerCase() === u.email!.toLowerCase())
      : undefined;
    const id = byMail?.id ?? deps.addUser({ name: u.name || u.email || 'Asana user', email: u.email ?? '' });
    userIds[u.gid] = id;
    links.users[id] = u.gid;
    return id;
  };

  /** Keeps Ovaro's order and asks the user (conflict) when both sides reordered differently. */
  const orderConflict = (
    id: string,
    key: 'sectionOrder' | 'taskOrder',
    name: string,
    local: Gid[],
    theirs: Gid[],
    label: (g: Gid) => string,
  ) => {
    result.conflicts += addConflict(links, id, {
      key,
      projectId: projectId!,
      name,
      local,
      remote: theirs,
      localText: local.map(label).join(', '),
      remoteText: theirs.map(label).join(', '),
      localAt: '',
      remoteAt: '',
    });
  };

  /** `mergeOrder` against the last sync; an order kept in Ovaro only stays apart until both agree. */
  const orderWay = (id: string, key: 'sectionOrder' | 'taskOrder', local: Gid[], theirs: Gid[]) => {
    const kept = keptKeys(links, id).includes(key);
    const way = mergeOrder(kept ? [] : links.order[id], local, theirs);
    if (way !== 'conflict') {
      dropConflict(links, id, key);
    }
    return way;
  };

  /** Project and section names: merged against the name at the last sync, like task values. */
  const mergeName = (
    id: Id,
    key: 'projectName' | 'sectionName' | 'projectColor' | 'projectNotes',
    local: string,
    theirs: string,
    set: (name: string) => void,
  ) => {
    const base = links.names[id];
    const kept = keptKeys(links, id).includes(key);
    if (local === theirs) {
      links.names[id] = theirs;
      dropConflict(links, id, key);
    } else if (!kept && (base === undefined || local === base)) {
      set(theirs);
      links.names[id] = theirs;
      dropConflict(links, id, key);
      result.changes.push({ dir: 'in', name: theirs, key, from: local, to: theirs });
    } else if (kept || theirs !== base) {
      result.conflicts += addConflict(links, id, {
        key,
        projectId: projectId!,
        name: local,
        local,
        remote: theirs,
        localText: local,
        remoteText: theirs,
        localAt: '',
        remoteAt: '',
      });
    }
    // else: renamed here only – the push sends it
  };

  // project
  let project: Project | undefined = projectId ? ws.projects[projectId] : undefined;
  if (!project) {
    projectId = deps.newId();
    project = {
      id: projectId,
      kind: 'project',
      name: remote.project.name,
      color: toColor(remote.project.color),
      icon: 'list',
      ownerId: ws.meId,
      memberIds: [ws.meId],
      privacy: 'public',
      description: remote.project.notes ?? '',
      sectionIds: [],
      customFieldIds: [],
      views: ['overview', 'list', 'board', 'timeline', 'gantt', 'calendar', 'workflow', 'dashboard', 'messages', 'files', 'note'],
      viewConfigs: {},
      archived: !!remote.project.archived,
      resources: [],
      baselines: [],
      createdAt: now,
    };
    ws.projects[projectId] = project;
    links.projects[projectId] = pgid;
    links.names[projectId] = project.name;
    links.names[`${projectId}#color`] = project.color;
    links.names[`${projectId}#notes`] = project.description;
  } else {
    const p = project;
    mergeName(projectId!, 'projectName', p.name, remote.project.name, (name) => (p.name = name));
    mergeName(`${projectId}#color`, 'projectColor', p.color, toColor(remote.project.color), (c) => (p.color = c as Color));
    mergeName(`${projectId}#notes`, 'projectNotes', p.description, remote.project.notes ?? '', (n) => (p.description = n));
  }
  project.startOn = remote.project.start_on ?? project.startOn;
  project.dueOn = remote.project.due_on ?? project.dueOn;
  project.source = { app: 'asana', label: 'Asana', id: pgid, url: `https://app.asana.com/0/${pgid}` };
  result.projectId = projectId!;

  // sections in Asana's order; local-only sections stay at the end; sections deleted here stay deleted
  const sectionIds = invert(links.sections);
  const remoteSectionIds: Id[] = [];
  for (const s of remote.sections) {
    const linked = sectionIds[s.gid];
    if (linked && !ws.sections[linked]) {
      continue;
    }
    if (linked) {
      const section = ws.sections[linked]!;
      mergeName(linked, 'sectionName', section.name, s.name, (name) => (section.name = name));
      remoteSectionIds.push(linked);
    } else {
      const id = deps.newId();
      ws.sections[id] = { id, projectId: projectId!, name: s.name, taskIds: [] } satisfies Section;
      links.sections[id] = s.gid;
      links.names[id] = s.name;
      remoteSectionIds.push(id);
    }
  }
  // section order: merged like a value (only Ovaro's change stays and goes to Asana; both → a conflict, Ovaro's stays)
  const gidsOf = (ids: Id[], map: Record<string, Gid>) => ids.map((id) => map[id]).filter((g): g is Gid => !!g);
  const sectionWay = orderWay(
    `p:${projectId}`,
    'sectionOrder',
    gidsOf(project.sectionIds, links.sections),
    gidsOf(remoteSectionIds, links.sections),
  );
  if (sectionWay === 'remote') {
    project.sectionIds = [...remoteSectionIds, ...project.sectionIds.filter((id) => !remoteSectionIds.includes(id))];
    links.order[`p:${projectId}`] = gidsOf(remoteSectionIds, links.sections);
  } else {
    project.sectionIds = [...project.sectionIds, ...remoteSectionIds.filter((id) => !project.sectionIds.includes(id))];
    if (sectionWay === 'conflict') {
      orderConflict(
        `p:${projectId}`,
        'sectionOrder',
        project.name,
        gidsOf(project.sectionIds, links.sections),
        gidsOf(remoteSectionIds, links.sections),
        (g) => remote.sections.find((s) => s.gid === g)?.name ?? g,
      );
    }
  }
  /** The Ovaro section of a section gid; the first section when it is unknown or deleted here. */
  const sectionOf = (gid: Gid | undefined): Id | undefined => {
    const id = gid ? invert(links.sections)[gid] : undefined;
    return id && ws.sections[id] ? id : remoteSectionIds[0];
  };

  // custom fields and their options
  const fieldIds = invert(links.fields);
  const optionIds = invert(links.options);
  for (const cf of [...(remote.fieldSettings ?? []).map((s) => s.custom_field), ...remote.tasks.flatMap((t) => t.custom_fields ?? [])]) {
    let fid = fieldIds[cf.gid];
    if (!fid || !ws.customFields[fid]) {
      fid = deps.newId();
      const type = FIELD_TYPES[cf.resource_subtype ?? cf.type ?? ''] ?? 'text';
      ws.customFields[fid] = {
        id: fid,
        name: cf.name,
        description: cf.description ?? '',
        type,
        options: [],
        precision: cf.precision ?? 0,
        scope: 'project',
      } satisfies CustomField;
      fieldIds[cf.gid] = fid;
      links.fields[fid] = cf.gid;
    }
    const field = ws.customFields[fid]!;
    for (const o of [...(cf.enum_options ?? []), ...(cf.enum_value ? [cf.enum_value] : []), ...(cf.multi_enum_values ?? [])]) {
      if (!optionIds[o.gid]) {
        const oid = deps.newId();
        field.options.push({ id: oid, name: o.name, color: toColor(o.color), enabled: o.enabled ?? true });
        optionIds[o.gid] = oid;
        links.options[oid] = o.gid;
      }
    }
    if (!project.customFieldIds.includes(fid)) {
      project.customFieldIds.push(fid);
    }
  }

  // tags by link, then by name
  const tagIds = invert(links.tags);
  const tagOf = (t: { gid: Gid; name: string; color?: string }): Id => {
    let id = tagIds[t.gid];
    if (!id || !ws.tags[id]) {
      id = Object.values(ws.tags).find((x) => x.name.toLowerCase() === t.name.toLowerCase())?.id ?? deps.newId();
      ws.tags[id] ??= { id, name: t.name, color: toColor(t.color) };
      tagIds[t.gid] = id;
      links.tags[id] = t.gid;
    }
    return id;
  };

  /** Writes one value of the Asana task into the Ovaro task. */
  const take = (task: Task, rt: AsanaTask, key: string) => {
    switch (key) {
      case 'name':
        task.name = rt.name;
        return;
      case 'notes':
        task.notes = rt.notes ?? '';
        return;
      case 'completed':
        task.completed = rt.completed;
        task.completedAt = rt.completed ? (rt.completed_at ?? task.completedAt ?? now) : undefined;
        return;
      case 'dueOn':
        task.dueOn = rt.due_on ?? undefined;
        return;
      case 'startOn':
        task.startOn = rt.start_on ?? undefined;
        return;
      case 'assignee': {
        const previous = task.assigneeId;
        task.assigneeId = userOf(rt.assignee);
        if (previous !== task.assigneeId) {
          removeFromMyTasks(ws, task.id);
        }
        if (task.assigneeId && !task.followerIds.includes(task.assigneeId)) {
          task.followerIds.push(task.assigneeId);
        }
        return;
      }
      case 'tags':
        task.tagIds = (rt.tags ?? []).map(tagOf);
        return;
      case 'followers':
        // only added: profiles here and people Asana dropped stay until removed here
        return;
      case 'liked':
        task.likes = rt.liked ? [...new Set([...task.likes, ws.meId])] : task.likes.filter((u) => u !== ws.meId);
        return;
      case 'dependencies':
        // tasks of other projects stay unknown here; the base keeps only the known ones, so nothing looks removed
        task.dependencyIds = (rt.dependencies ?? []).map((d) => taskIds[d.gid]).filter((id): id is Id => !!id && !!ws.tasks[id]);
        return;
    }
    if (key.startsWith('field:')) {
      const fid = fieldIds[key.slice(6)];
      const cf = rt.custom_fields?.find((x) => x.gid === key.slice(6));
      const v = cf ? fieldValue(cf, optionIds, userIds) : null;
      if (fid && v != null) {
        task.values[fid] = v;
      } else if (fid) {
        delete task.values[fid];
      }
    }
    // section and parent: placed below
  };

  // tasks
  const taskIds = invert(links.tasks);
  const remoteGids = new Set(remote.tasks.map((t) => t.gid));
  /** Remote tasks not brought in: deleted here (or under such a task). */
  const skipped = new Set<Gid>();
  /** Tasks placed where Asana has them in this pull. */
  const placed = new Set<Id>();
  const sectionOrder = new Map<Id, Id[]>();
  const subtaskOrder = new Map<Id, Id[]>();
  for (const rt of remote.tasks) {
    const linked = taskIds[rt.gid];
    if ((linked && !ws.tasks[linked]) || (rt.parent && skipped.has(rt.parent.gid))) {
      skipped.add(rt.gid);
      continue;
    }
    const snap = remoteSnapshot(rt, pgid);
    userOf(rt.assignee);
    let task = linked ? ws.tasks[linked] : undefined;
    const isNew = !task;
    if (!task) {
      const id = deps.newId();
      task = {
        id,
        name: rt.name,
        notes: '',
        type: 'task',
        completed: false,
        subtaskIds: [],
        memberships: [],
        tagIds: [],
        followerIds: [ws.meId],
        dependencyIds: [],
        values: {},
        likes: [],
        createdAt: rt.created_at ?? now,
        createdById: userOf(rt.created_by ? { gid: rt.created_by.gid } : null) ?? ws.meId,
        modifiedAt: rt.modified_at ?? now,
      };
      ws.tasks[id] = task;
      taskIds[rt.gid] = id;
      links.tasks[id] = rt.gid;
      result.created++;
    }
    const old = links.snapshots[task.id];
    const before = isNew ? undefined : localSnapshot(ws, task, links, projectId!);
    const m = before ? merge(old, before, snap, keptKeys(links, task.id)) : { take: keysOf(snap), keep: [], conflicts: [], base: snap };
    for (const key of m.take) {
      take(task, rt, key);
      if (!isNew) {
        result.changes.push({
          dir: 'in',
          name: rt.name,
          key,
          label: fieldLabel(ws, links, key),
          from: describe(ws, links, key, valueOf(before, key)),
          to: describe(ws, links, key, valueOf(snap, key)),
        });
      }
    }
    if (isNew) {
      result.changes.push({ dir: 'in', name: rt.name, key: 'created', from: '', to: rt.name });
    } else if (m.take.length) {
      result.updated++;
    }
    if (isNew || !old || snap.remoteModifiedAt !== old.remoteModifiedAt) {
      // not merged value by value: the kind of task, its approval and (only added) followers
      task.type = rt.resource_subtype === 'milestone' ? 'milestone' : rt.resource_subtype === 'approval' ? 'approval' : 'task';
      task.approvalStatus = task.type === 'approval' ? (rt.approval_status ?? 'pending') : undefined;
      task.followerIds = [...new Set([...task.followerIds, ...(rt.followers ?? []).map((f) => userOf(f)!).filter(Boolean)])];
      if (m.take.length && !m.keep.length && !m.conflicts.length) {
        task.modifiedAt = rt.modified_at ?? now;
      }
    }
    const conflicts: Conflict[] = m.conflicts.map((key) => ({
      key,
      projectId: projectId!,
      name: task.name,
      label: fieldLabel(ws, links, key),
      local: valueOf(before, key),
      remote: valueOf(snap, key),
      localText: describe(ws, links, key, valueOf(before, key)),
      remoteText: describe(ws, links, key, valueOf(snap, key)),
      localAt: task.modifiedAt,
      remoteAt: rt.modified_at ?? '',
    }));
    result.conflicts += setConflicts(links, task.id, conflicts);
    links.snapshots[task.id] = { ...m.base, remoteModifiedAt: snap.remoteModifiedAt };
    if (m.take.includes('followers')) {
      links.snapshots[task.id]!.followers = localSnapshot(ws, task, links, projectId!).followers;
    }
    if (m.take.includes('dependencies')) {
      links.snapshots[task.id]!.dependencies = localSnapshot(ws, task, links, projectId!).dependencies;
    }

    // structure: Asana's, unless it was moved here (the push sends that) or moved on both sides (a conflict)
    if (![...m.keep, ...m.conflicts].some((k) => k === 'section' || k === 'parent')) {
      if (rt.parent) {
        const parentId = taskIds[rt.parent.gid];
        if (parentId && ws.tasks[parentId]) {
          task.parentId = parentId;
          task.memberships = task.memberships.filter((x) => x.projectId !== projectId);
          subtaskOrder.set(parentId, [...(subtaskOrder.get(parentId) ?? []), task.id]);
          placed.add(task.id);
        }
      } else {
        task.parentId = undefined;
        const sectionId = sectionOf(rt.memberships?.find((x) => x.project?.gid === pgid)?.section?.gid);
        if (sectionId) {
          task.memberships = [...task.memberships.filter((x) => x.projectId !== projectId), { projectId: projectId!, sectionId }];
          sectionOrder.set(sectionId, [...(sectionOrder.get(sectionId) ?? []), task.id]);
          placed.add(task.id);
        }
      }
    }
    placeInMyTasks(ws, task);
  }
  // order: Asana's; tasks moved by this pull leave their old place; everything else keeps its place after them
  const inSection = (id: Id, sid: Id) =>
    ws.tasks[id]?.parentId === undefined && !!ws.tasks[id]?.memberships.some((x) => x.projectId === projectId && x.sectionId === sid);
  for (const sid of project.sectionIds) {
    const section = ws.sections[sid];
    if (section) {
      const own = sectionOrder.get(sid) ?? [];
      const stays = section.taskIds.filter((id) => !placed.has(id) || inSection(id, sid));
      const way = orderWay(`s:${sid}`, 'taskOrder', gidsOf(stays, links.tasks), gidsOf(own, links.tasks));
      if (way === 'remote') {
        section.taskIds = [...own, ...stays.filter((id) => !own.includes(id))];
        links.order[`s:${sid}`] = gidsOf(own, links.tasks);
      } else {
        section.taskIds = [...stays, ...own.filter((id) => !stays.includes(id))];
        if (way === 'conflict') {
          const label = (g: Gid) => ws.tasks[invert(links.tasks)[g] ?? '']?.name ?? g;
          orderConflict(`s:${sid}`, 'taskOrder', section.name, gidsOf(stays, links.tasks), gidsOf(own, links.tasks), label);
        }
      }
    }
  }
  for (const t of Object.values(ws.tasks)) {
    const own = subtaskOrder.get(t.id) ?? [];
    if (own.length || t.subtaskIds.some((id) => placed.has(id))) {
      const stays = t.subtaskIds.filter((id) => !placed.has(id) || ws.tasks[id]?.parentId === t.id);
      // subtask order: merged like the order in a section
      const way = orderWay(`t:${t.id}`, 'taskOrder', gidsOf(stays, links.tasks), gidsOf(own, links.tasks));
      if (way === 'remote') {
        t.subtaskIds = [...own, ...stays.filter((id) => !own.includes(id))];
        links.order[`t:${t.id}`] = gidsOf(own, links.tasks);
      } else {
        t.subtaskIds = [...stays, ...own.filter((id) => !stays.includes(id))];
        if (way === 'conflict') {
          const label = (g: Gid) => ws.tasks[invert(links.tasks)[g] ?? '']?.name ?? g;
          orderConflict(`t:${t.id}`, 'taskOrder', t.name, gidsOf(stays, links.tasks), gidsOf(own, links.tasks), label);
        }
      }
    }
  }

  // sections deleted in Asana: gone here too when empty; otherwise they stay here (unlinked, the push makes them anew)
  const remoteSectionGids = new Set(remote.sections.map((s) => s.gid));
  for (const sid of [...project.sectionIds]) {
    const gid = links.sections[sid];
    const section = ws.sections[sid];
    if (!gid || remoteSectionGids.has(gid) || !section) {
      continue;
    }
    if (!section.taskIds.length && project.sectionIds.length > 1) {
      project.sectionIds = project.sectionIds.filter((x) => x !== sid);
      delete ws.sections[sid];
      result.changes.push({ dir: 'in', name: section.name, key: 'deleted', from: section.name, to: '' });
    }
    delete links.sections[sid];
    delete links.names[sid];
  }

  // comments
  const storyIds = invert(links.stories);
  for (const [taskGid, stories] of Object.entries(remote.stories)) {
    const taskId = taskIds[taskGid];
    if (!taskId || !ws.tasks[taskId]) {
      continue;
    }
    const there = new Set(stories.map((s) => s.gid));
    for (const story of Object.values(ws.stories)) {
      const gid = links.stories[story.id];
      if (story.target.id === taskId && gid && !there.has(gid) && story.text === (links.names[`story:${story.id}`] ?? story.text)) {
        delete ws.stories[story.id];
        delete links.stories[story.id];
        delete links.names[`story:${story.id}`];
      }
    }
    for (const s of stories) {
      const known = storyIds[s.gid] ? ws.stories[storyIds[s.gid]!] : undefined;
      if (known && s.text) {
        const base = links.names[`story:${known.id}`] ?? known.text;
        if (s.text !== base && known.text === base) {
          known.text = s.text;
        }
        links.names[`story:${known.id}`] = known.text === s.text ? s.text : base;
        continue;
      }
      if (storyIds[s.gid] || !s.text) {
        continue;
      }
      const id = deps.newId();
      ws.stories[id] = {
        id,
        target: { type: 'task', id: taskId },
        kind: 'comment',
        authorId: userOf(s.created_by) ?? ws.meId,
        text: s.text,
        createdAt: s.created_at,
        likes: [],
      };
      links.stories[id] = s.gid;
      links.names[`story:${id}`] = s.text;
    }
  }

  // attachments: Asana's become links here (its files need an Asana login); gone there and untouched here → gone here
  const attachmentIds = invert(links.attachments);
  for (const [taskGid, list] of Object.entries(remote.attachments ?? {})) {
    const taskId = taskIds[taskGid];
    if (!taskId || !ws.tasks[taskId]) {
      continue;
    }
    const there = new Set(list.map((a) => a.gid));
    for (const a of Object.values(ws.attachments)) {
      const gid = links.attachments[a.id];
      if (a.target.type === 'task' && a.target.id === taskId && gid && !there.has(gid)) {
        delete ws.attachments[a.id];
        delete links.attachments[a.id];
      }
    }
    for (const a of list) {
      const url = a.permanent_url ?? a.view_url;
      if (attachmentIds[a.gid] || !url) {
        continue;
      }
      const id = deps.newId();
      ws.attachments[id] = {
        id,
        target: { type: 'task', id: taskId },
        name: a.name,
        mime: 'text/uri-list',
        size: 0,
        url,
        uploadedById: ws.meId,
        createdAt: now,
      };
      links.attachments[id] = a.gid;
    }
  }

  // linked tasks of this project that Asana no longer lists here
  const tree = new Set(projectTree(ws, projectId!).map((t) => t.id));
  result.missing = [...tree].filter((id) => links.tasks[id] && !remoteGids.has(links.tasks[id]!));
  links.syncedAt[projectId!] = now;
  return result;
}

/**
 * Whether a task or one of its subtasks was changed here since the last sync (or made here and not sent yet) – such a
 * task is not removed when it is gone in Asana; the user decides.
 */
export function touchedHere(ws: Workspace, links: Links, id: Id, projectId: Id): boolean {
  const task = ws.tasks[id];
  const base = links.snapshots[id];
  if (!task) {
    return false;
  }
  if (!links.tasks[id] || !base) {
    return true;
  }
  const local = localSnapshot(ws, task, links, projectId);
  const changed = keysOf(base, local).some(
    (k) => k !== 'section' && k !== 'parent' && valueOf(base, k) !== undefined && !same(valueOf(local, k), valueOf(base, k)),
  );
  return changed || task.subtaskIds.some((sid) => touchedHere(ws, links, sid, projectId));
}

/** Removes tasks that are gone in Asana (and their subtasks) from the workspace and the links. */
export function removeTasks(ws: Workspace, links: Links, ids: Id[]): void {
  const drop = (id: Id) => {
    const t = ws.tasks[id];
    if (!t) {
      return;
    }
    t.subtaskIds.forEach(drop);
    for (const s of Object.values(ws.sections)) {
      s.taskIds = s.taskIds.filter((x) => x !== id);
    }
    if (t.parentId && ws.tasks[t.parentId]) {
      ws.tasks[t.parentId]!.subtaskIds = ws.tasks[t.parentId]!.subtaskIds.filter((x) => x !== id);
    }
    delete ws.tasks[id];
    delete links.tasks[id];
    delete links.snapshots[id];
  };
  ids.forEach(drop);
}

/** What to send to Asana for one project. */
export interface PushPlan {
  /** Local sections without a link, in order. */
  newSections: Id[];
  /** Local tasks without a link, parents before children. */
  newTasks: Id[];
  /** Linked tasks changed here since the last sync: the changed keys and custom field gids (open conflicts left out). */
  changed: { id: Id; keys: SnapshotKey[]; fields: Gid[] }[];
  /** Local comments on linked or new tasks without a link. */
  newComments: Id[];
  /** The project or its linked sections, renamed here since the last sync. */
  renamed: { id: Id; kind: 'project' | 'section'; name: string }[];
  /** Sections reordered here (`project`) and sections whose tasks were reordered here, since the last sync. */
  reorder: { sections: boolean; inSections: Id[]; inParents: Id[] };
  /** Colour or description of the project changed here since the last sync. */
  meta: { color?: Color; notes?: string };
  /** Linked comments edited here since the last sync. */
  editedComments: Id[];
}

export function localChanges(ws: Workspace, links: Links, projectId: Id): PushPlan {
  const project = ws.projects[projectId];
  const tasks = projectTree(ws, projectId, links);
  const newTasks = tasks.filter((t) => !links.tasks[t.id]).map((t) => t.id);
  const changed = tasks
    .filter((t) => links.tasks[t.id] && links.snapshots[t.id])
    .map((t) => {
      const base = links.snapshots[t.id]!;
      const local = localSnapshot(ws, t, links, projectId);
      const open = openKeys(links, t.id);
      // a key the base does not know (snapshots from before it was synced) is not sent: the next pull compares it
      const diff = keysOf(base, local).filter(
        (k) => !open.has(k) && valueOf(base, k) !== undefined && !same(valueOf(local, k), valueOf(base, k)),
      );
      return {
        id: t.id,
        keys: diff.filter((k) => !k.startsWith('field:')) as SnapshotKey[],
        fields: diff.filter((k) => k.startsWith('field:')).map((k) => k.slice(6)),
      };
    })
    .filter((c) => c.keys.length || c.fields.length);
  const ids = new Set(tasks.map((t) => t.id));
  const newComments = Object.values(ws.stories)
    .filter((s) => s.kind === 'comment' && s.target.type === 'task' && ids.has(s.target.id) && !links.stories[s.id])
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((s) => s.id);
  const renamed: PushPlan['renamed'] = [];
  const known = (id: Id) => links.names[id] !== undefined;
  if (
    project &&
    links.projects[projectId] &&
    known(projectId) &&
    links.names[projectId] !== project.name &&
    !openKeys(links, projectId).size
  ) {
    renamed.push({ id: projectId, kind: 'project', name: project.name });
  }
  for (const sid of project?.sectionIds ?? []) {
    const section = ws.sections[sid];
    if (section && links.sections[sid] && known(sid) && links.names[sid] !== section.name && !openKeys(links, sid).size) {
      renamed.push({ id: sid, kind: 'section', name: section.name });
    }
  }
  const meta: PushPlan['meta'] = {};
  const changedHere = (key: string, value: string) =>
    links.names[`${projectId}#${key}`] !== undefined &&
    links.names[`${projectId}#${key}`] !== value &&
    !openKeys(links, `${projectId}#${key}`).size;
  if (project && links.projects[projectId]) {
    if (changedHere('color', project.color)) {
      meta.color = project.color;
    }
    if (changedHere('notes', project.description)) {
      meta.notes = project.description;
    }
  }
  const editedComments = Object.values(ws.stories)
    .filter(
      (s) =>
        ids.has(s.target.id) &&
        links.stories[s.id] &&
        links.names[`story:${s.id}`] !== undefined &&
        links.names[`story:${s.id}`] !== s.text,
    )
    .map((s) => s.id);
  const differs = (key: string, local: Gid[]) => {
    const base = links.order[key];
    return (
      !!base &&
      !openKeys(links, key).size &&
      !same(
        local.filter((g) => base.includes(g)),
        base.filter((g) => local.includes(g)),
      )
    );
  };
  const gids = (localIds: Id[], map: Record<string, Gid>) => localIds.map((id) => map[id]).filter((g): g is Gid => !!g);
  const reorder = {
    sections: !!project && differs(`p:${projectId}`, gids(project.sectionIds, links.sections)),
    inSections: (project?.sectionIds ?? []).filter(
      (sid) => links.sections[sid] && differs(`s:${sid}`, gids(ws.sections[sid]?.taskIds ?? [], links.tasks)),
    ),
    inParents: tasks
      .filter((t) => links.tasks[t.id] && t.subtaskIds.length && differs(`t:${t.id}`, gids(t.subtaskIds, links.tasks)))
      .map((t) => t.id),
  };
  return {
    reorder,
    newSections: (project?.sectionIds ?? []).filter((id) => !links.sections[id]),
    newTasks,
    changed,
    newComments,
    renamed,
    meta,
    editedComments,
  };
}

/**
 * Remembers the current names of a linked project and its linked sections as synced, where none is known yet (links
 * from before names were kept) – or all of them after a push. Returns whether something changed.
 */
export function rememberNames(ws: Workspace, links: Links, projectId: Id, all = false): boolean {
  const project = ws.projects[projectId];
  if (!project || !links.projects[projectId]) {
    return false;
  }
  let changed = false;
  const remember = (id: Id, name: string) => {
    if ((all || links.names[id] === undefined) && links.names[id] !== name) {
      links.names[id] = name;
      changed = true;
    }
  };
  remember(projectId, project.name);
  for (const sid of project.sectionIds) {
    if (links.sections[sid] && ws.sections[sid]) {
      remember(sid, ws.sections[sid]!.name);
    }
  }
  return changed;
}

/** The project syncs by itself. Off – or never switched on, as after a restored backup – nothing goes in or out by itself. */
export const syncIsOn = (ws: Workspace, links: Links, projectId: Id): boolean =>
  !!links.auto[projectId] && !ws.projects[projectId]?.source?.paused;

/**
 * A linked task deleted here whose project has its sync off: the deletion waits until the sync is on again, or the user
 * syncs the project by hand (`manual`). The project is found through the remembered section of the task (or of its top
 * parent).
 */
export function heldByPause(ws: Workspace, links: Links, id: Id, manual?: Id): boolean {
  const idOf = invert(links.tasks);
  let snap = links.snapshots[id];
  for (let depth = 0; snap?.parent && depth < 20; depth++) {
    snap = links.snapshots[idOf[snap.parent] ?? ''];
  }
  const projectId = ws.sections[invert(links.sections)[snap?.section ?? ''] ?? '']?.projectId;
  return !!projectId && projectId !== manual && !syncIsOn(ws, links, projectId);
}

/**
 * Linked tasks deleted here (`ids`: the tasks the user deleted): the gid to delete in Asana, and every link that goes
 * with it – the task and its subtasks, found through the parents remembered in the snapshots.
 */
export function deletedTasks(ws: Workspace, links: Links, ids: Id[]): { gid: Gid; drop: Id[] }[] {
  const idOf = invert(links.tasks);
  const gone = Object.keys(links.tasks).filter((id) => !ws.tasks[id]);
  const rootGid = (id: Id, roots: Set<Gid>): Gid | undefined => {
    let gid: Gid | null | undefined = links.tasks[id];
    for (let i = 0; gid && i < 60; i++) {
      if (roots.has(gid)) {
        return gid;
      }
      const parent: Gid | null | undefined = links.snapshots[idOf[gid] ?? '']?.parent;
      gid = parent && !ws.tasks[idOf[parent] ?? ''] ? parent : undefined;
    }
    return undefined;
  };
  const roots = new Set(ids.filter((id) => !ws.tasks[id] && links.tasks[id]).map((id) => links.tasks[id]!));
  return [...roots].map((gid) => ({ gid, drop: gone.filter((id) => rootGid(id, roots) === gid) }));
}

/**
 * A task's data in Asana's terms for create, or for an update of the given keys and custom field gids (an emptied
 * field is sent as null). Section, parent and tags go through their own requests.
 */
export function taskPayload(
  ws: Workspace,
  links: Links,
  task: Task,
  projectId: Id,
  keys?: SnapshotKey[],
  fieldGids: Gid[] = [],
): Record<string, unknown> {
  const s = localSnapshot(ws, task, links, projectId);
  const all = !keys;
  const data: Record<string, unknown> = {};
  if (all || keys.includes('name')) {
    data.name = s.name;
  }
  if (all || keys.includes('notes')) {
    data.notes = s.notes;
  }
  if (all || keys.includes('completed')) {
    data.completed = s.completed;
  }
  if (all || keys.includes('dueOn') || keys.includes('startOn')) {
    data.due_on = s.dueOn;
    // Asana needs a due date when a start date is set
    data.start_on = s.dueOn ? s.startOn : null;
  }
  if (all || keys.includes('liked')) {
    if (!all || s.liked) {
      data.liked = s.liked;
    }
  }
  if (all || keys.includes('assignee')) {
    if (s.assignee || !task.assigneeId) {
      data.assignee = s.assignee;
    }
  }
  const gids = all ? Object.keys(s.fields) : fieldGids;
  if (gids.length) {
    const fields: Record<Gid, unknown> = {};
    for (const gid of gids) {
      const v = s.fields[gid] ?? null;
      const fieldId = invert(links.fields)[gid];
      const type = fieldId ? ws.customFields[fieldId]?.type : undefined;
      if (type && ['text', 'number', 'enum', 'multi_enum', 'date', 'people'].includes(type)) {
        fields[gid] = type === 'date' ? (v ? { date: v } : null) : v;
      }
    }
    if (Object.keys(fields).length) {
      data.custom_fields = fields;
    }
  }
  if (all && task.type !== 'task') {
    data.resource_subtype = task.type === 'milestone' ? 'milestone' : 'approval';
  }
  return data;
}

/** Snapshot after a successful push: the local values are now Asana's too. */
export const pushedSnapshot = (ws: Workspace, links: Links, task: Task, projectId: Id, remoteModifiedAt: string): Snapshot => ({
  ...localSnapshot(ws, task, links, projectId),
  remoteModifiedAt,
});

/** Task text for Asana (Markdown mentions and links become plain text). */
export const plainText = (markdown: string): string =>
  markdown
    .replace(/@\[([^\]]+)\]\(user:[\w-]+\)/g, '@$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .replace(/\*\*([^*]+)\*\*/g, '$1');
