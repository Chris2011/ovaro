import type { Id, Workspace } from './types';

/**
 * Early builds of Ovaro filled a new workspace with demo data. It is gone from the app; this removes what an old start
 * left behind – only the demo's own things (recognised by its people's addresses and names), never what the user made.
 */
const DEMO_EMAILS = ['mara@example.com', 'jonas@example.com', 'lea@example.com', 'tom@example.com', 'aylin@example.com'];
const DEMO_PROJECTS = ['Website Relaunch', 'Product Launch Q1', 'IT Requests', 'Team offsite'];
const DEMO_TEAMS = ['Product', 'Marketing'];
const DEMO_GOALS = ['Grow active customers to 5 000', 'Launch the new website', 'Successful v2 launch'];
const DEMO_PORTFOLIOS = ['Company initiatives'];
const DEMO_PAGES = ['How we work'];
const DEMO_FIELDS = ['Priority', 'Status', 'Effort (points)', 'Budget', 'Channel'];
const DEMO_TAGS = ['bug', 'design', 'quick win', 'customer'];
const DEMO_PRIVATE_TASKS = ['Prepare 1:1 with Mara'];

/** The demo's people are in this workspace (its fingerprint). */
export const hasDemoData = (ws: Workspace): boolean => Object.values(ws.users).filter((u) => DEMO_EMAILS.includes(u.email)).length >= 3;

/** Removes the demo's projects, tasks, people, teams, goals, portfolio, page, fields and tags. Returns true if it did. */
export function removeDemoData(ws: Workspace): boolean {
  if (!hasDemoData(ws)) {
    return false;
  }
  const demoUsers = new Set(
    Object.values(ws.users)
      .filter((u) => DEMO_EMAILS.includes(u.email))
      .map((u) => u.id),
  );
  const projects = new Set(
    Object.values(ws.projects)
      .filter((p) => (p.kind === 'project' && DEMO_PROJECTS.includes(p.name)) || (p.kind === 'my-tasks' && demoUsers.has(p.ownerId)))
      .map((p) => p.id),
  );

  // tasks: those whose projects are all demo projects (plus their subtasks), and the demo's private task
  const doomed = new Set<Id>();
  const drop = (id: Id) => {
    const t = ws.tasks[id];
    if (t && !doomed.has(id)) {
      doomed.add(id);
      t.subtaskIds.forEach(drop);
    }
  };
  for (const t of Object.values(ws.tasks)) {
    if (
      !t.parentId &&
      ((t.memberships.length && t.memberships.every((m) => projects.has(m.projectId))) || DEMO_PRIVATE_TASKS.includes(t.name))
    ) {
      drop(t.id);
    }
  }
  for (const id of doomed) {
    delete ws.tasks[id];
  }
  for (const t of Object.values(ws.tasks)) {
    t.memberships = t.memberships.filter((m) => !projects.has(m.projectId));
    t.subtaskIds = t.subtaskIds.filter((id) => !doomed.has(id));
    t.dependencyIds = t.dependencyIds.filter((id) => !doomed.has(id));
    t.followerIds = t.followerIds.filter((id) => !demoUsers.has(id));
    if (t.assigneeId && demoUsers.has(t.assigneeId)) {
      t.assigneeId = undefined;
    }
  }
  for (const id of projects) {
    ws.projects[id]?.sectionIds.forEach((s) => delete ws.sections[s]);
    delete ws.projects[id];
  }
  for (const s of Object.values(ws.sections)) {
    s.taskIds = s.taskIds.filter((id) => !doomed.has(id));
  }
  for (const [id, story] of Object.entries(ws.stories)) {
    if (
      (story.target.type === 'task' && doomed.has(story.target.id)) ||
      (story.target.type === 'project' && projects.has(story.target.id)) ||
      demoUsers.has(story.authorId)
    ) {
      delete ws.stories[id];
    }
  }
  for (const [id, n] of Object.entries(ws.notifications)) {
    if ((n.target.type === 'task' && doomed.has(n.target.id)) || (n.actorId && demoUsers.has(n.actorId))) {
      delete ws.notifications[id];
    }
  }
  for (const [id, s] of Object.entries(ws.statusUpdates)) {
    if (s.target.type === 'project' && projects.has(s.target.id)) {
      delete ws.statusUpdates[id];
    }
  }
  const byName = <T extends { id: Id }>(record: Record<Id, T>, names: string[], key: (x: T) => string) => {
    const ids = Object.values(record)
      .filter((x) => names.includes(key(x)))
      .map((x) => x.id);
    ids.forEach((id) => delete record[id]);
    return new Set(ids);
  };
  byName(ws.teams, DEMO_TEAMS, (t) => t.name);
  const goals = byName(ws.goals, DEMO_GOALS, (g) => g.name);
  const portfolios = byName(ws.portfolios, DEMO_PORTFOLIOS, (p) => p.name);
  const pages = byName(ws.pages, DEMO_PAGES, (p) => p.title);
  // fields and tags only when nothing else uses them
  const usedFields = new Set(Object.values(ws.tasks).flatMap((t) => Object.keys(t.values)));
  for (const f of Object.values(ws.customFields)) {
    if (DEMO_FIELDS.includes(f.name) && !usedFields.has(f.id)) {
      delete ws.customFields[f.id];
    }
  }
  const usedTags = new Set(Object.values(ws.tasks).flatMap((t) => t.tagIds));
  for (const tag of Object.values(ws.tags)) {
    if (DEMO_TAGS.includes(tag.name) && !usedTags.has(tag.id)) {
      delete ws.tags[tag.id];
    }
  }
  for (const id of demoUsers) {
    delete ws.users[id];
  }
  const me = ws.users[ws.meId];
  if (me?.email === 'chris@example.com') {
    me.email = '';
  }
  const gone = (ref: string) => {
    const [kind, id] = ref.split(':');
    return (
      (kind === 'project' && projects.has(id!)) ||
      (kind === 'goal' && goals.has(id!)) ||
      (kind === 'portfolio' && portfolios.has(id!)) ||
      (kind === 'page' && pages.has(id!))
    );
  };
  ws.favorites = ws.favorites.filter((r) => !gone(r));
  ws.recent = ws.recent.filter((r) => !gone(r));
  return true;
}
