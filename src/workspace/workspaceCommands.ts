import type { CommandRegistry } from '@/commands/registry';
import { AppError } from '@/shared/errors';
import type { Disposable } from '@/shared/events';
import { tr } from '@/shared/i18n/i18n';
import { toast } from '@/toast/toasts';
import { insertAt, need, nonEmpty, without } from './commandKit';
import { addMyTasks, createUser, newId } from './schema';
import { liftDeepSubtasks, MAX_SUBTASK_DEPTH } from './subtaskDepth';
import type { WorkspaceSession } from './startWorkspace';
import type { Color, Id, User } from './types';

const RECENT = 12;

/** Undo/redo, workspaces (switch, create, rename, delete), people and teams. */
export function registerWorkspaceCommands(commands: CommandRegistry, session: WorkspaceSession): Disposable[] {
  const { store, history } = session;
  const ws = () => store.ws;
  return [
    commands.register({
      id: 'edit.undo',
      title: 'commands.undo',
      category: 'edit',
      keybinding: 'Mod+Z',
      when: () => history.canUndo,
      description: 'Undoes the last change.',
      run: () => {
        const label = history.undo();
        if (label) {
          toast({ kind: 'info', text: 'toast.undone', params: { step: tr(label) } });
        }
      },
    }),
    commands.register({
      id: 'edit.redo',
      title: 'commands.redo',
      category: 'edit',
      keybinding: ['Mod+Shift+Z', 'Mod+Y'],
      when: () => history.canRedo,
      description: 'Redoes the last undone change.',
      run: () => {
        history.redo();
      },
    }),
    commands.register({
      id: 'workspace.get',
      title: 'commands.workspaceGet',
      palette: false,
      readOnly: true,
      description: 'Overview of the open workspace: name, me, people, teams, projects, fields, tags, goals, portfolios.',
      run: () => {
        const w = ws();
        return {
          id: w.id,
          name: w.name,
          meId: w.meId,
          today: new Date().toISOString().slice(0, 10),
          users: Object.values(w.users).map(({ id, name, email, title }) => ({ id, name, email, title })),
          teams: Object.values(w.teams).map(({ id, name, memberIds }) => ({ id, name, memberIds })),
          projects: Object.values(w.projects)
            .filter((p) => p.kind === 'project')
            .map(({ id, name, teamId, archived }) => ({ id, name, teamId, archived })),
          customFields: Object.values(w.customFields).map(({ id, name, type, options }) => ({
            id,
            name,
            type,
            options: options.map((o) => ({ id: o.id, name: o.name })),
          })),
          tags: Object.values(w.tags).map(({ id, name }) => ({ id, name })),
          goals: Object.values(w.goals).map(({ id, name, ownerId, timePeriod, status }) => ({ id, name, ownerId, timePeriod, status })),
          portfolios: Object.values(w.portfolios).map(({ id, name }) => ({ id, name })),
        };
      },
    }),
    commands.register({
      id: 'workspace.rename',
      title: 'commands.workspaceRename',
      palette: false,
      undoable: true,
      description: 'Renames the open workspace.',
      params: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
      run: (p: { name: string }) => {
        ws().name = nonEmpty(p.name, 'workspace.emptyName');
        void session.save().then(session.refreshList);
      },
    }),
    commands.register({
      id: 'workspace.setSubtaskDepth',
      title: 'commands.workspaceSubtaskDepth',
      palette: false,
      undoable: true,
      description:
        'Sets how many levels of subtasks tasks may have (1–50, default 10). Subtasks below the new limit move up to the deepest allowed level, none is deleted. Returns how many moved.',
      params: { type: 'object', properties: { depth: { type: 'integer', minimum: 1, maximum: MAX_SUBTASK_DEPTH } }, required: ['depth'] },
      run: (p: { depth: number }) => {
        const depth = Number(p.depth);
        if (!Number.isInteger(depth) || depth < 1 || depth > MAX_SUBTASK_DEPTH) {
          throw new AppError('workspace.badSubtaskDepth', 'Subtask levels must be a whole number from 1 to 50', { max: MAX_SUBTASK_DEPTH });
        }
        ws().settings = { ...ws().settings, subtaskDepth: depth };
        return { moved: liftDeepSubtasks(ws(), depth) };
      },
    }),
    commands.register({
      id: 'workspace.create',
      title: 'commands.workspaceCreate',
      palette: false,
      description: 'Creates and opens a new, empty workspace.',
      params: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
      run: (p: { name: string }) => session.create(nonEmpty(p.name, 'workspace.emptyName')),
    }),
    commands.register({
      id: 'workspace.open',
      title: 'commands.workspaceOpen',
      palette: false,
      description: 'Opens another saved workspace.',
      params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      run: async (p: { id: Id }) => {
        if (!(await session.open(p.id))) {
          throw new AppError('workspace.notFound', 'Workspace not found', { id: p.id });
        }
      },
    }),
    commands.register({
      id: 'workspace.list',
      title: 'commands.workspaceList',
      palette: false,
      readOnly: true,
      description: 'Saved workspaces on this device.',
      run: async () => {
        await session.refreshList();
        return session.list.value;
      },
    }),
    commands.register({
      id: 'workspace.delete',
      title: 'commands.workspaceDelete',
      palette: false,
      remote: false,
      description: 'Deletes a saved workspace for good (cannot be undone).',
      params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      run: (p: { id: Id }) => session.remove(p.id),
    }),
    commands.register({
      id: 'workspace.visit',
      title: 'commands.workspaceVisit',
      palette: false,
      remote: false,
      description: 'Remembers a recently opened item (ref like project:<id>).',
      params: { type: 'object', properties: { ref: { type: 'string' } }, required: ['ref'] },
      // not undoable on purpose: opening something is no change the user wants to undo
      run: (p: { ref: string }) => {
        const recent = ws().recent;
        if (recent[0] !== p.ref) {
          insertAt(recent, p.ref, 0);
          recent.splice(RECENT);
        }
      },
    }),
    commands.register({
      id: 'user.create',
      title: 'commands.userCreate',
      palette: false,
      undoable: true,
      description: 'Adds a person (a local profile) to the workspace. Returns the id.',
      params: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          email: { type: 'string' },
          title: { type: 'string' },
          role: { type: 'string', enum: ['admin', 'member', 'guest'] },
        },
        required: ['name'],
      },
      run: (p: { name: string; email?: string; title?: string; role?: User['role'] }) => {
        const w = ws();
        const user = createUser(nonEmpty(p.name, 'user.emptyName'), p.email ?? '', Object.keys(w.users).length, p.role ?? 'member');
        user.title = p.title;
        w.users[user.id] = user;
        addMyTasks(w, user.id);
        return user.id;
      },
    }),
    commands.register({
      id: 'user.update',
      title: 'commands.userUpdate',
      palette: false,
      undoable: true,
      description: 'Changes a person: name, email, title, colour, capacity (hours/week), vacation, role.',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          email: { type: 'string' },
          title: { type: 'string' },
          capacity: { type: 'number', description: 'Hours per week' },
          vacation: {
            type: 'object',
            description: 'Out of office {from, to} (YYYY-MM-DD), or null',
            properties: { from: { type: 'string' }, to: { type: 'string' } },
          },
        },
        required: ['id'],
      },
      run: (p: Partial<User> & { id: Id }) => {
        const user = need(ws(), 'users', p.id);
        if (p.name !== undefined) {
          user.name = nonEmpty(p.name, 'user.emptyName');
        }
        for (const key of ['email', 'title', 'color', 'capacity', 'vacation', 'role'] as const) {
          if (p[key] !== undefined) {
            (user as unknown as Record<string, unknown>)[key] = p[key];
          }
        }
      },
    }),
    commands.register({
      id: 'user.delete',
      title: 'commands.userDelete',
      palette: false,
      undoable: true,
      description: 'Removes a person: their tasks become unassigned.',
      params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      run: (p: { id: Id }) => {
        const w = ws();
        need(w, 'users', p.id);
        if (p.id === w.meId) {
          throw new AppError('user.cannotDeleteMe', 'You cannot remove yourself');
        }
        for (const t of Object.values(w.tasks)) {
          if (t.assigneeId === p.id) {
            t.assigneeId = undefined;
          }
          without(t.followerIds, p.id);
        }
        for (const team of Object.values(w.teams)) {
          without(team.memberIds, p.id);
        }
        for (const proj of Object.values(w.projects)) {
          if (proj.kind === 'my-tasks' && proj.ownerId === p.id) {
            proj.sectionIds.forEach((s) => delete w.sections[s]);
            delete w.projects[proj.id];
          } else {
            without(proj.memberIds, p.id);
          }
        }
        delete w.users[p.id];
      },
    }),
    commands.register({
      id: 'team.create',
      title: 'commands.teamCreate',
      palette: false,
      undoable: true,
      description: 'Creates a team with members (user ids; I am always in it). Returns the id.',
      params: {
        type: 'object',
        properties: { name: { type: 'string' }, description: { type: 'string' }, memberIds: { type: 'array', items: { type: 'string' } } },
        required: ['name'],
      },
      run: (p: { name: string; description?: string; memberIds?: Id[]; color?: Color }) => {
        const w = ws();
        const id = newId();
        w.teams[id] = {
          id,
          name: nonEmpty(p.name, 'team.emptyName'),
          description: p.description ?? '',
          memberIds: [...new Set([w.meId, ...(p.memberIds ?? [])])],
          color: p.color ?? 'indigo',
        };
        return id;
      },
    }),
    commands.register({
      id: 'team.update',
      title: 'commands.teamUpdate',
      palette: false,
      undoable: true,
      description: 'Changes a team: name, description, members.',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          description: { type: 'string' },
          memberIds: { type: 'array', items: { type: 'string' } },
        },
        required: ['id'],
      },
      run: (p: { id: Id; name?: string; description?: string; memberIds?: Id[] }) => {
        const team = need(ws(), 'teams', p.id);
        if (p.name !== undefined) {
          team.name = nonEmpty(p.name, 'team.emptyName');
        }
        if (p.description !== undefined) {
          team.description = p.description;
        }
        if (p.memberIds) {
          team.memberIds = [...new Set(p.memberIds)];
        }
      },
    }),
  ];
}
