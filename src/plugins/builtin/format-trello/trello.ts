import {
  COLORS,
  newId,
  type Color,
  type Id,
  type Project,
  type Section,
  type Tag,
  type Task,
  type User,
  type Workspace,
} from '@/plugin-api';

/** What an import adds to the workspace (structurally the core's `WorkspaceFragment`). */
export type Fragment = Partial<Pick<Workspace, 'projects' | 'sections' | 'tasks' | 'tags' | 'users'>>;

/** The parts of a Trello board export (Board menu > Print, export and share > Export as JSON) that are imported. */
export interface TrelloBoard {
  name: string;
  desc?: string;
  lists: { id: string; name: string; closed?: boolean; pos?: number }[];
  cards: {
    id: string;
    name: string;
    desc?: string;
    due?: string | null;
    start?: string | null;
    closed?: boolean;
    dueComplete?: boolean;
    idList: string;
    idLabels?: string[];
    idMembers?: string[];
    idChecklists?: string[];
    pos?: number;
  }[];
  labels?: { id: string; name?: string; color?: string | null }[];
  checklists?: { id: string; idCard: string; name?: string; pos?: number; checkItems?: { name: string; state?: string; pos?: number }[] }[];
  members?: { id: string; fullName?: string; username?: string }[];
}

export const isTrelloBoard = (data: unknown): data is TrelloBoard =>
  !!data && typeof data === 'object' && Array.isArray((data as TrelloBoard).lists) && Array.isArray((data as TrelloBoard).cards);

// Trello's label colours as Ovaro colours.
const LABEL_COLORS: Record<string, Color> = {
  green: 'green',
  yellow: 'yellow',
  orange: 'orange',
  red: 'red',
  purple: 'purple',
  blue: 'blue',
  sky: 'aqua',
  lime: 'yellow-green',
  pink: 'pink',
  black: 'cool-gray',
};

const byPos = <T extends { pos?: number }>(items: readonly T[]) => [...items].sort((a, b) => (a.pos ?? 0) - (b.pos ?? 0));
const now = () => new Date().toISOString();

function newTask(name: string, by: Id, init: Partial<Task>): Task {
  const stamp = now();
  return {
    id: newId(),
    name,
    notes: '',
    type: 'task',
    completed: false,
    subtaskIds: [],
    memberships: [],
    tagIds: [],
    followerIds: [by],
    dependencyIds: [],
    values: {},
    likes: [],
    createdAt: stamp,
    createdById: by,
    modifiedAt: stamp,
    ...init,
  };
}

/**
 * A Trello board as a new project: lists become sections, cards tasks (description, start and due date, archived →
 * completed, labels → tags, first member → assignee), checklist items subtasks, members people (matched by name).
 */
export function trelloToFragment(board: TrelloBoard, ws: Workspace): { fragment: Fragment; projectId: Id } {
  const me = ws.meId;
  const f = { projects: {}, sections: {}, tasks: {}, tags: {}, users: {} } as Required<Fragment>;
  const project: Project = {
    id: newId(),
    kind: 'project',
    name: board.name || 'Trello',
    color: 'blue',
    icon: 'board',
    ownerId: me,
    memberIds: [me],
    privacy: 'public',
    description: board.desc ?? '',
    sectionIds: [],
    customFieldIds: [],
    views: ['overview', 'board', 'list', 'timeline', 'gantt', 'calendar', 'workflow', 'dashboard', 'messages', 'files', 'note'],
    viewConfigs: {},
    archived: false,
    resources: [],
    baselines: [],
    createdAt: now(),
  };
  f.projects[project.id] = project;

  const users = Object.values(ws.users);
  const people = new Map<string, User>();
  for (const m of board.members ?? []) {
    const name = m.fullName || m.username || 'Trello';
    let user = users.find((u) => u.name.toLowerCase() === name.toLowerCase());
    if (!user) {
      user = { id: newId(), name, email: '', color: COLORS[(users.length * 3 + 2) % COLORS.length]!, capacity: 40, role: 'member' };
      users.push(user);
      f.users[user.id] = user;
    }
    people.set(m.id, user);
    if (!project.memberIds.includes(user.id)) {
      project.memberIds.push(user.id);
    }
  }

  const tags = Object.values(ws.tags);
  const labels = new Map<string, Tag>();
  for (const l of board.labels ?? []) {
    const name = l.name || l.color || 'label';
    let tag = tags.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (!tag) {
      tag = { id: newId(), name, color: LABEL_COLORS[l.color ?? ''] ?? 'none' };
      tags.push(tag);
      f.tags[tag.id] = tag;
    }
    labels.set(l.id, tag);
  }

  const sections = new Map<string, Section>();
  for (const l of byPos(board.lists)) {
    const s: Section = { id: newId(), projectId: project.id, name: l.name, taskIds: [] };
    sections.set(l.id, s);
    f.sections[s.id] = s;
    project.sectionIds.push(s.id);
  }

  for (const c of byPos(board.cards)) {
    const section = sections.get(c.idList);
    if (!section) {
      continue;
    }
    const completed = !!c.closed || !!c.dueComplete;
    const assignee = c.idMembers?.map((id) => people.get(id)).find(Boolean);
    const task = newTask(c.name, me, {
      notes: c.desc ?? '',
      completed,
      memberships: [{ projectId: project.id, sectionId: section.id }],
      tagIds: [...new Set((c.idLabels ?? []).map((id) => labels.get(id)?.id).filter((id): id is Id => !!id))],
      ...(c.due ? { dueOn: c.due.slice(0, 10) } : {}),
      ...(c.start ? { startOn: c.start.slice(0, 10) } : {}),
      ...(completed ? { completedById: me } : {}),
      ...(assignee ? { assigneeId: assignee.id } : {}),
    });
    f.tasks[task.id] = task;
    section.taskIds.push(task.id);
    const checklists = byPos((board.checklists ?? []).filter((cl) => cl.idCard === c.id));
    for (const cl of checklists) {
      for (const item of byPos(cl.checkItems ?? [])) {
        const done = item.state === 'complete';
        const sub = newTask(item.name, me, { parentId: task.id, completed: done, ...(done ? { completedById: me } : {}) });
        f.tasks[sub.id] = sub;
        task.subtaskIds.push(sub.id);
      }
    }
  }
  return { fragment: f, projectId: project.id };
}
