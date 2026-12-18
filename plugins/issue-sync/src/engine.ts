import type { Color, Id, Task, Workspace } from '@/plugin-api';
import type { Issue, IssueValues, RemoteComment, Repo } from './types';

/** A repository (or Jira project) mirrored as an Ovaro project. `live` off: imported, nothing syncs any more. */
export interface ProjectLink {
  connectionId: string;
  repo: Repo;
  live: boolean;
  syncedAt?: string;
  /** Instant updates: the service's webhook calls the sync server, which tells this device to sync now. */
  hook?: Hook;
}

/** A webhook on the sync server (ADR-008): its address, a member token to listen with, and the secret key. */
export interface Hook {
  /** The Ovaro server the service calls. */
  url: string;
  key: string;
}

/** A task that mirrors an issue; `base` is both sides at the last sync (the third side of the merge). */
export interface TaskLink {
  projectId: Id;
  key: string;
  url: string;
  base: IssueValues;
  /** The issue's `updatedAt` when its comments were last read. */
  seenAt?: string;
}

/** Changed here and there differently: the task keeps its value, the issue keeps its own, until the user picks one. */
export interface Conflict {
  taskId: Id;
  field: keyof IssueValues;
  mine: unknown;
  theirs: unknown;
}

export interface Links {
  projects: Record<Id, ProjectLink>;
  tasks: Record<Id, TaskLink>;
  conflicts: Conflict[];
  /** People of a service and who they are here: connection id → the service's person id → user id. */
  people: Record<string, Record<string, Id>>;
  /** Comments that came in or went out: story id → its task and the comment's id there. */
  comments: Record<Id, { taskId: Id; id: string }>;
}

export const emptyLinks = (): Links => ({ projects: {}, tasks: {}, conflicts: [], people: {}, comments: {} });

export const FIELDS = ['title', 'body', 'closed', 'labels', 'assignee', 'milestone', 'start', 'due'] as const;
export const noValues = (): IssueValues => ({ title: '', body: '', closed: false, labels: [], assignee: '', milestone: '' });

/**
 * What the values of a task need besides the task: who is who on the service, and its milestones. A person or section
 * the service does not know holds the old value (`base`) – nothing goes out that it could not take.
 */
export interface Known {
  projectId: Id;
  people: Record<string, Id>;
  milestones: string[];
}

/** Labels compare as a set, upper and lower case alike (a tag here is found that way); no value is ''. */
const norm = (field: keyof IssueValues, v: unknown) =>
  field === 'labels' ? ((v as string[] | undefined) ?? []).map((l) => l.toLowerCase()).sort() : (v ?? '');
const same = (field: keyof IssueValues, a: unknown, b: unknown) => JSON.stringify(norm(field, a)) === JSON.stringify(norm(field, b));

/** The values of a task as an issue would have them. */
export function localValues(ws: Workspace, task: Task, known: Known, base: IssueValues = noValues()): IssueValues {
  const person = task.assigneeId ? Object.entries(known.people).find(([, id]) => id === task.assigneeId)?.[0] : '';
  const project = ws.projects[known.projectId];
  const sectionId = task.memberships.find((m) => m.projectId === known.projectId)?.sectionId;
  const section = sectionId ? ws.sections[sectionId] : undefined;
  // the first section means "no milestone", unless it is one itself (the first list of a Trello board)
  const milestone = !section
    ? ''
    : known.milestones.includes(section.name)
      ? section.name
      : sectionId === project?.sectionIds[0]
        ? ''
        : undefined;
  return {
    title: task.name,
    body: task.notes,
    closed: task.completed,
    labels: task.tagIds.flatMap((id) => (ws.tags[id] ? [ws.tags[id].name] : [])),
    assignee: person ?? base.assignee,
    milestone: milestone ?? base.milestone,
    start: task.startOn,
    due: task.dueOn,
  };
}

export interface Merged {
  /** What the task should become (only the fields that change). */
  local: Partial<IssueValues>;
  /** What the issue should become, or undefined when it stays. */
  remote?: IssueValues;
  base: IssueValues;
  conflicts: Conflict[];
}

/**
 * The three-way merge of one task and its issue, field by field: changed on one side only, that side wins; on both
 * sides to the same value, fine; on both sides differently, a conflict – nothing is overwritten. Resolving a conflict
 * moves the base to the losing side, so the next merge carries the winner over. A field the service does not have
 * (undefined there) stays out of it.
 */
export function merge(taskId: Id, base: IssueValues, mine: IssueValues, theirs: IssueValues): Merged {
  const local: Partial<IssueValues> = {};
  const remote = { ...theirs };
  const next = { ...base };
  const conflicts: Conflict[] = [];
  let push = false;
  for (const f of FIELDS) {
    if (theirs[f] === undefined) {
      continue;
    }
    if (same(f, mine[f], theirs[f])) {
      (next as Record<string, unknown>)[f] = mine[f];
    } else if (same(f, mine[f], base[f])) {
      (local as Record<string, unknown>)[f] = theirs[f];
      (next as Record<string, unknown>)[f] = theirs[f];
    } else if (same(f, theirs[f], base[f])) {
      (remote as Record<string, unknown>)[f] = mine[f];
      (next as Record<string, unknown>)[f] = mine[f];
      push = true;
    } else {
      conflicts.push({ taskId, field: f, mine: mine[f], theirs: theirs[f] });
    }
  }
  return { local, remote: push ? remote : undefined, base: next, conflicts };
}

/** Moves the base of a conflicted field to the side that loses, so the next sync carries the winner over. */
export function resolve(links: Links, taskId: Id, field: keyof IssueValues, take: 'mine' | 'theirs'): void {
  const conflict = links.conflicts.find((c) => c.taskId === taskId && c.field === field);
  const link = links.tasks[taskId];
  if (!conflict || !link) {
    return;
  }
  (link.base as unknown as Record<string, unknown>)[field] = take === 'mine' ? conflict.theirs : conflict.mine;
  links.conflicts = links.conflicts.filter((c) => c !== conflict);
}

/** What a sync of one project does, worked out before anything is written. */
export interface Plan {
  /** New issues: new tasks. */
  create: Issue[];
  /** Linked tasks that take values from their issue. */
  pull: { taskId: Id; values: Partial<IssueValues> }[];
  /** Issues to change (with `issue`) or to create from a new task. */
  push: { taskId: Id; issue?: Issue; values: IssueValues }[];
  /** New bases of linked tasks. */
  bases: Record<Id, IssueValues>;
  conflicts: Conflict[];
  /** Links to drop: the task is gone (nothing is deleted on the other side). */
  unlink: Id[];
}

/** Compares a project's tasks with the repository's issues. Without `live`, nothing goes out (an import). */
export function planSync(ws: Workspace, links: Links, known: Known, issues: Issue[], live: boolean): Plan {
  const projectId = known.projectId;
  const plan: Plan = { create: [], pull: [], push: [], bases: {}, conflicts: [], unlink: [] };
  const byKey = new Map(issues.map((i) => [i.key, i]));
  const linked = new Set<string>();
  for (const [taskId, link] of Object.entries(links.tasks)) {
    if (link.projectId !== projectId) {
      continue;
    }
    const task = ws.tasks[taskId];
    const issue = byKey.get(link.key);
    if (!task) {
      plan.unlink.push(taskId);
      continue;
    }
    if (!issue) {
      // deleted there: the task stays, and so does its link – without it the task would go out as a new issue
      continue;
    }
    linked.add(link.key);
    const base = { ...noValues(), ...link.base };
    const m = merge(taskId, base, localValues(ws, task, known, base), issue);
    if (Object.keys(m.local).length) {
      plan.pull.push({ taskId, values: m.local });
    }
    if (m.remote && live) {
      plan.push.push({ taskId, issue, values: m.remote });
    }
    // nothing goes out without live: fields that would have, keep their old base so they go out once it is on
    const held = m.remote && !live ? FIELDS.filter((f) => !same(f, m.remote![f], issue[f])) : [];
    plan.bases[taskId] = { ...m.base, ...pick(base, held) };
    plan.conflicts.push(...m.conflicts);
  }
  plan.create = issues.filter((i) => !linked.has(i.key));
  if (live) {
    const project = ws.projects[projectId];
    for (const sid of project?.sectionIds ?? []) {
      for (const tid of ws.sections[sid]?.taskIds ?? []) {
        const task = ws.tasks[tid];
        if (task && !task.parentId && !links.tasks[tid] && task.name.trim()) {
          plan.push.push({ taskId: tid, values: localValues(ws, task, known) });
        }
      }
    }
  }
  return plan;
}

const pick = (i: IssueValues, keys: string[]) => Object.fromEntries(keys.map((k) => [k, (i as unknown as Record<string, unknown>)[k]]));

/** A comment to add to a task: it came from the issue. */
export interface IncomingComment extends RemoteComment {
  taskId: Id;
}

/** What comes in: new issues, changed tasks, new comments – and the names of people, for new profiles. */
export interface Incoming extends Pick<Plan, 'create' | 'pull'> {
  comments?: IncomingComment[];
  names?: Record<string, string>;
}

export interface Applied {
  /** New tasks by issue key. */
  created: Record<string, Id>;
  /** New stories by comment id. */
  comments: Record<string, Id>;
  /** The service's people now known here (found by name or new). */
  people: Record<string, Id>;
}

/**
 * Writes the incoming side into the workspace (inside an undoable command). A person found here by name, or else a new
 * profile; a milestone is the section of that name (made when missing, the first section is "none").
 */
export function applyIncoming(
  ws: Workspace,
  projectId: Id,
  plan: Incoming,
  known: Pick<Known, 'people'>,
  deps: { newId: () => string; now: () => string; colorAt: (i: number) => Color },
): Applied {
  const applied: Applied = { created: {}, comments: {}, people: {} };
  const project = ws.projects[projectId];
  const section = project ? ws.sections[project.sectionIds[0] ?? ''] : undefined;
  if (!project || !section) {
    return applied;
  }
  const userId = (person: string) => {
    const found = known.people[person] ?? applied.people[person];
    if (found && ws.users[found]) {
      return found;
    }
    const name = plan.names?.[person] || person;
    const id = Object.values(ws.users).find((u) => u.name.toLowerCase() === name.toLowerCase())?.id ?? deps.newId();
    ws.users[id] ??= { id, name, email: '', color: deps.colorAt(Object.keys(ws.users).length * 3 + 2), capacity: 40, role: 'member' };
    applied.people[person] = id;
    return id;
  };
  const sectionFor = (milestone: string) => {
    if (!milestone) {
      return section;
    }
    const found = project.sectionIds.map((id) => ws.sections[id]).find((s) => s?.name === milestone);
    if (found) {
      return found;
    }
    const id = deps.newId();
    ws.sections[id] = { id, projectId, name: milestone, taskIds: [] };
    project.sectionIds.push(id);
    return ws.sections[id];
  };
  const moveTo = (task: Task, milestone: string) => {
    const target = sectionFor(milestone);
    const membership = task.memberships.find((m) => m.projectId === projectId);
    if (!membership || membership.sectionId === target.id) {
      return;
    }
    const from = ws.sections[membership.sectionId];
    if (from) {
      from.taskIds = from.taskIds.filter((id) => id !== task.id);
    }
    target.taskIds.push(task.id);
    membership.sectionId = target.id;
  };
  const tagId = (name: string) => {
    const found = Object.values(ws.tags).find((t) => t.name.toLowerCase() === name.toLowerCase());
    if (found) {
      return found.id;
    }
    const id = deps.newId();
    ws.tags[id] = { id, name, color: deps.colorAt(Object.keys(ws.tags).length) };
    return id;
  };
  const write = (task: Task, v: Partial<IssueValues>) => {
    if (v.title !== undefined) {
      task.name = v.title;
    }
    if (v.body !== undefined) {
      task.notes = v.body;
    }
    if (v.closed !== undefined && v.closed !== task.completed) {
      task.completed = v.closed;
      task.completedAt = v.closed ? deps.now() : undefined;
      task.completedById = v.closed ? ws.meId : undefined;
    }
    if (v.labels !== undefined) {
      task.tagIds = v.labels.map(tagId);
    }
    if (v.assignee !== undefined) {
      task.assigneeId = v.assignee ? userId(v.assignee) : undefined;
    }
    if (v.milestone !== undefined) {
      moveTo(task, v.milestone);
    }
    if (v.start !== undefined) {
      task.startOn = v.start || undefined;
    }
    if (v.due !== undefined) {
      task.dueOn = v.due || undefined;
      task.dueTime = v.due ? task.dueTime : undefined;
    }
    task.modifiedAt = deps.now();
  };
  for (const p of plan.pull) {
    const task = ws.tasks[p.taskId];
    if (task) {
      write(task, p.values);
    }
  }
  for (const issue of plan.create) {
    const id = deps.newId();
    const task: Task = {
      id,
      name: '',
      notes: '',
      type: 'task',
      completed: false,
      subtaskIds: [],
      memberships: [{ projectId, sectionId: section.id }],
      tagIds: [],
      followerIds: [ws.meId],
      dependencyIds: [],
      values: {},
      likes: [],
      createdAt: deps.now(),
      createdById: ws.meId,
      modifiedAt: deps.now(),
    };
    ws.tasks[id] = task;
    section.taskIds.push(id);
    write(task, issue);
    applied.created[issue.key] = id;
  }
  for (const c of plan.comments ?? []) {
    if (!ws.tasks[c.taskId]) {
      continue;
    }
    const id = deps.newId();
    ws.stories[id] = {
      id,
      target: { type: 'task', id: c.taskId },
      kind: 'comment',
      authorId: userId(c.author),
      text: c.body,
      createdAt: c.createdAt,
      likes: [],
    };
    applied.comments[c.id] = id;
  }
  return applied;
}

/**
 * Comments of linked tasks to read now: issues that changed since their comments were last read (and have any).
 * Comments made here that never went out, to send – only while live.
 */
export function commentWork(ws: Workspace, links: Links, projectId: Id, issues: Issue[], live: boolean) {
  const byKey = new Map(issues.map((i) => [i.key, i]));
  const read: { taskId: Id; issue: Issue }[] = [];
  const send: { taskId: Id; issue: Issue; storyId: Id; body: string }[] = [];
  const sent = new Set(Object.keys(links.comments));
  const tasks = Object.entries(links.tasks).filter(([id, l]) => l.projectId === projectId && ws.tasks[id]);
  const mine = new Set(tasks.map(([id]) => id));
  for (const [taskId, link] of tasks) {
    const issue = byKey.get(link.key);
    if (issue && issue.commentCount !== 0 && (!issue.updatedAt || issue.updatedAt !== link.seenAt)) {
      read.push({ taskId, issue });
    }
  }
  if (live) {
    for (const story of Object.values(ws.stories)) {
      const issue = byKey.get(links.tasks[story.target.id]?.key ?? '');
      if (story.kind === 'comment' && story.target.type === 'task' && mine.has(story.target.id) && !sent.has(story.id) && issue) {
        const author = story.authorId === ws.meId ? '' : `**${ws.users[story.authorId]?.name ?? ''}:** `;
        send.push({ taskId: story.target.id, issue, storyId: story.id, body: author + story.text });
      }
    }
  }
  return { read, send };
}
