import type { CommandRegistry, JsonSchema } from '@/commands/registry';
import { AppError } from '@/shared/errors';
import type { Disposable } from '@/shared/events';
import { insertAt, logActivity, need, nonEmpty, without } from './commandKit';
import { domainEvents } from './events';
import { createField, createProjectEntity, createSection, newId } from './schema';
import type { WorkspaceStore } from './workspaceStore';
import type { Color, CustomField, EnumOption, Id, Privacy, Project, ProjectViewKind, ViewConfig } from './types';

const PID: JsonSchema = { type: 'string', description: 'Project id' };
const COLOR: JsonSchema = { type: 'string', description: 'Colour name, e.g. blue, green, red, purple' };

export interface CreateProjectParams {
  name: string;
  teamId?: Id;
  color?: Color;
  icon?: string;
  privacy?: Privacy;
  description?: string;
  /** Section names; default: one untitled section. */
  sections?: string[];
  /** First tab. */
  defaultView?: ProjectViewKind;
  startOn?: string;
  dueOn?: string;
}

/** Project, section, custom field, tag and favourite commands. */
export function registerProjectCommands(commands: CommandRegistry, store: WorkspaceStore): Disposable[] {
  const ws = () => store.ws;
  const project = (id: Id) => need(ws(), 'projects', id);

  const createProject = (p: CreateProjectParams): Id => {
    const w = ws();
    const name = nonEmpty(p?.name, 'project.emptyName');
    if (p.teamId) {
      need(w, 'teams', p.teamId);
    }
    const proj = createProjectEntity(name, w.meId, {
      teamId: p.teamId,
      color: p.color ?? 'blue',
      icon: p.icon ?? 'list',
      privacy: p.privacy ?? 'public',
      description: p.description ?? '',
      startOn: p.startOn,
      dueOn: p.dueOn,
    });
    if (p.defaultView && proj.views.includes(p.defaultView)) {
      proj.views = [p.defaultView, ...proj.views.filter((v) => v !== p.defaultView)];
    }
    w.projects[proj.id] = proj;
    for (const sectionName of p.sections?.length ? p.sections : ['sections.untitled']) {
      const s = createSection(proj.id, sectionName);
      w.sections[s.id] = s;
      proj.sectionIds.push(s.id);
    }
    logActivity(w, { type: 'project', id: proj.id }, 'projectCreated');
    domainEvents.emit({ type: 'project.created', projectId: proj.id });
    return proj.id;
  };

  return [
    commands.register({
      id: 'project.list',
      title: 'commands.projectList',
      palette: false,
      readOnly: true,
      description: 'All projects: id, name, team, owner, archived, number of open tasks.',
      run: () =>
        Object.values(ws().projects)
          .filter((p) => p.kind === 'project')
          .map(({ id, name, teamId, ownerId, archived, sectionIds }) => ({
            id,
            name,
            teamId,
            ownerId,
            archived,
            sections: sectionIds.map((s) => ({ id: s, name: ws().sections[s]?.name })),
          })),
    }),
    commands.register({
      id: 'project.get',
      title: 'commands.projectGet',
      palette: false,
      readOnly: true,
      description: 'A project with its sections and their tasks (id, name, assignee, due, completed).',
      params: { type: 'object', properties: { id: PID }, required: ['id'] },
      run: (p: { id: Id }) => {
        const w = ws();
        const proj = project(p.id);
        return {
          ...proj,
          sections: proj.sectionIds.map((sid) => {
            const s = w.sections[sid]!;
            return {
              id: s.id,
              name: s.name,
              tasks: s.taskIds.map((tid) => {
                const t = w.tasks[tid]!;
                return { id: t.id, name: t.name, assigneeId: t.assigneeId, dueOn: t.dueOn, completed: t.completed };
              }),
            };
          }),
        };
      },
    }),
    commands.register({
      id: 'project.create',
      title: 'commands.projectCreate',
      palette: false,
      undoable: true,
      description: 'Creates a project with the given sections. Returns its id.',
      params: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          teamId: { type: 'string' },
          color: COLOR,
          privacy: { type: 'string', enum: ['public', 'team', 'private'] },
          description: { type: 'string' },
          sections: { type: 'array', items: { type: 'string' } },
          defaultView: { type: 'string', enum: ['list', 'board', 'timeline', 'calendar', 'overview'] },
          startOn: { type: 'string' },
          dueOn: { type: 'string' },
        },
        required: ['name'],
      },
      run: createProject,
    }),
    commands.register({
      id: 'project.update',
      title: 'commands.projectUpdate',
      palette: false,
      undoable: true,
      description: 'Changes a project: name, colour, icon, description, privacy, team, dates, brief, archived.',
      params: {
        type: 'object',
        properties: {
          id: PID,
          name: { type: 'string' },
          color: COLOR,
          icon: { type: 'string' },
          description: { type: 'string' },
          privacy: { type: 'string', enum: ['public', 'team', 'private'] },
          teamId: { type: 'string' },
          startOn: { type: 'string' },
          dueOn: { type: 'string' },
          brief: { type: 'string' },
          archived: { type: 'boolean' },
        },
        required: ['id'],
      },
      run: (p: Partial<Project> & { id: Id }) => {
        const proj = project(p.id);
        if (p.name !== undefined) {
          proj.name = nonEmpty(p.name, 'project.emptyName');
        }
        for (const key of ['color', 'icon', 'description', 'privacy', 'teamId', 'brief', 'archived'] as const) {
          if (p[key] !== undefined) {
            (proj as unknown as Record<string, unknown>)[key] = p[key];
          }
        }
        if (p.startOn !== undefined) {
          proj.startOn = p.startOn || undefined;
        }
        if (p.dueOn !== undefined) {
          proj.dueOn = p.dueOn || undefined;
        }
        domainEvents.emit({ type: 'project.updated', projectId: proj.id });
      },
    }),
    commands.register({
      id: 'project.delete',
      title: 'commands.projectDelete',
      palette: false,
      undoable: true,
      description:
        'Deletes a project. Its tasks that live in no other project are deleted too. A synced project stays in the app it syncs with (e.g. Asana) unless original is true.',
      params: {
        type: 'object',
        properties: { id: PID, original: { type: 'boolean', description: 'Also delete it in the app it syncs with' } },
        required: ['id'],
      },
      run: (p: { id: Id; original?: boolean }) => {
        const w = ws();
        const taskIds: Id[] = [];
        const proj = project(p.id);
        if (proj.kind !== 'project') {
          throw new AppError('project.cannotDelete', 'My tasks cannot be deleted');
        }
        for (const sid of proj.sectionIds) {
          for (const tid of w.sections[sid]?.taskIds ?? []) {
            const t = w.tasks[tid];
            if (!t) {
              continue;
            }
            t.memberships = t.memberships.filter((m) => m.projectId !== proj.id);
            if (!t.memberships.length && !t.assigneeId) {
              const drop = (id: Id) => {
                w.tasks[id]?.subtaskIds.forEach(drop);
                delete w.tasks[id];
                taskIds.push(id);
              };
              drop(t.id);
            }
          }
          delete w.sections[sid];
        }
        for (const portfolio of Object.values(w.portfolios)) {
          without(portfolio.items, `project:${proj.id}`);
        }
        without(w.favorites, `project:${proj.id}`);
        without(w.recent, `project:${proj.id}`);
        delete w.projects[proj.id];
        domainEvents.emit({ type: 'project.deleted', projectId: proj.id, taskIds, sectionIds: proj.sectionIds, original: !!p.original });
      },
    }),
    commands.register({
      id: 'project.duplicate',
      title: 'commands.projectDuplicate',
      palette: false,
      undoable: true,
      description: 'Copies a project with its sections, tasks (open ones only unless all is true) and settings.',
      params: { type: 'object', properties: { id: PID, name: { type: 'string' }, all: { type: 'boolean' } }, required: ['id'] },
      run: (p: { id: Id; name?: string; all?: boolean }) => {
        const w = ws();
        const source = project(p.id);
        const copy: Project = {
          ...(JSON.parse(JSON.stringify(source)) as Project),
          id: newId(),
          name: p.name ?? `${source.name} (copy)`,
          sectionIds: [],
          memberIds: [w.meId],
          ownerId: w.meId,
          createdAt: new Date().toISOString(),
        };
        w.projects[copy.id] = copy;
        const map = new Map<Id, Id>();
        const copyTask = (id: Id, parentId?: Id): Id | undefined => {
          const t = w.tasks[id];
          if (!t || (t.completed && !p.all)) {
            return undefined;
          }
          const nid = newId();
          map.set(id, nid);
          w.tasks[nid] = {
            ...(JSON.parse(JSON.stringify(t)) as typeof t),
            id: nid,
            parentId,
            memberships: [],
            subtaskIds: [],
            likes: [],
            createdAt: new Date().toISOString(),
          };
          w.tasks[nid]!.subtaskIds = t.subtaskIds.map((s) => copyTask(s, nid)).filter((s): s is Id => !!s);
          return nid;
        };
        for (const sid of source.sectionIds) {
          const s = w.sections[sid]!;
          const ns = createSection(copy.id, s.name);
          ns.marksComplete = s.marksComplete;
          w.sections[ns.id] = ns;
          copy.sectionIds.push(ns.id);
          for (const tid of s.taskIds) {
            const nid = copyTask(tid);
            if (nid) {
              ns.taskIds.push(nid);
              w.tasks[nid]!.memberships.push({ projectId: copy.id, sectionId: ns.id });
            }
          }
        }
        // dependencies inside the copy point at the copies
        for (const [oldId, nid] of map) {
          w.tasks[nid]!.dependencyIds = w.tasks[oldId]!.dependencyIds.map((d) => map.get(d)).filter((d): d is Id => !!d);
        }
        return copy.id;
      },
    }),
    commands.register({
      id: 'project.setMembers',
      title: 'commands.projectSetMembers',
      palette: false,
      undoable: true,
      description: 'Adds (add) or removes (remove) project members by user id.',
      params: {
        type: 'object',
        properties: { id: PID, add: { type: 'array', items: { type: 'string' } }, remove: { type: 'array', items: { type: 'string' } } },
        required: ['id'],
      },
      run: (p: { id: Id; add?: Id[]; remove?: Id[] }) => {
        const proj = project(p.id);
        for (const u of p.add ?? []) {
          need(ws(), 'users', u);
          if (!proj.memberIds.includes(u)) {
            proj.memberIds.push(u);
          }
        }
        for (const u of p.remove ?? []) {
          if (u !== proj.ownerId) {
            without(proj.memberIds, u);
          }
        }
      },
    }),
    commands.register({
      id: 'project.setViewConfig',
      title: 'commands.projectSetViewConfig',
      palette: false,
      undoable: true,
      description: 'Saves how a view of a project groups, sorts, filters and which fields it hides.',
      params: {
        type: 'object',
        properties: { id: PID, view: { type: 'string' }, config: { type: 'object' } },
        required: ['id', 'view', 'config'],
      },
      run: (p: { id: Id; view: ProjectViewKind; config: ViewConfig }) => {
        const proj = project(p.id);
        proj.viewConfigs[p.view] = { ...proj.viewConfigs[p.view], ...JSON.parse(JSON.stringify(p.config)) };
      },
    }),
    commands.register({
      id: 'project.setViews',
      title: 'commands.projectSetViews',
      palette: false,
      undoable: true,
      description: 'Sets the tabs of a project in order (first = default).',
      params: { type: 'object', properties: { id: PID, views: { type: 'array', items: { type: 'string' } } }, required: ['id', 'views'] },
      run: (p: { id: Id; views: ProjectViewKind[] }) => {
        if (!p.views.length) {
          throw new AppError('project.noViews', 'A project needs at least one tab');
        }
        project(p.id).views = [...new Set(p.views)];
      },
    }),
    commands.register({
      id: 'section.create',
      title: 'commands.sectionCreate',
      palette: false,
      undoable: true,
      description: 'Adds a section (a list heading / board column) to a project at index (end when missing).',
      params: {
        type: 'object',
        properties: { projectId: PID, name: { type: 'string' }, index: { type: 'integer' } },
        required: ['projectId', 'name'],
      },
      run: (p: { projectId: Id; name: string; index?: number }) => {
        const w = ws();
        const proj = project(p.projectId);
        const s = createSection(proj.id, p.name?.trim() || 'sections.untitled');
        w.sections[s.id] = s;
        insertAt(proj.sectionIds, s.id, p.index);
        domainEvents.emit({ type: 'section.updated', sectionId: s.id, projectId: proj.id });
        return s.id;
      },
    }),
    commands.register({
      id: 'section.update',
      title: 'commands.sectionUpdate',
      palette: false,
      undoable: true,
      description: 'Renames a section or sets its board options (marksComplete, wipLimit).',
      params: {
        type: 'object',
        properties: { id: { type: 'string' }, name: { type: 'string' }, marksComplete: { type: 'boolean' }, wipLimit: { type: 'integer' } },
        required: ['id'],
      },
      run: (p: { id: Id; name?: string; marksComplete?: boolean; wipLimit?: number | null }) => {
        const s = need(ws(), 'sections', p.id);
        if (p.name !== undefined) {
          s.name = nonEmpty(p.name, 'section.emptyName');
        }
        if (p.marksComplete !== undefined) {
          s.marksComplete = p.marksComplete;
        }
        if (p.wipLimit !== undefined) {
          s.wipLimit = p.wipLimit || undefined;
        }
        domainEvents.emit({ type: 'section.updated', sectionId: s.id, projectId: s.projectId });
      },
    }),
    commands.register({
      id: 'section.move',
      title: 'commands.sectionMove',
      palette: false,
      undoable: true,
      description: 'Moves a section to another position in its project.',
      params: { type: 'object', properties: { id: { type: 'string' }, index: { type: 'integer' } }, required: ['id', 'index'] },
      run: (p: { id: Id; index: number }) => {
        const s = need(ws(), 'sections', p.id);
        insertAt(project(s.projectId).sectionIds, s.id, p.index);
      },
    }),
    commands.register({
      id: 'section.moveToProject',
      title: 'commands.sectionMoveToProject',
      palette: false,
      undoable: true,
      description:
        'Moves a section with its tasks to another project, at index among its sections (end when missing). A task that is in the target project already stays where it is there.',
      params: {
        type: 'object',
        properties: { id: { type: 'string' }, projectId: PID, index: { type: 'integer' } },
        required: ['id', 'projectId'],
      },
      run: (p: { id: Id; projectId: Id; index?: number }) => {
        const w = ws();
        const s = need(w, 'sections', p.id);
        const from = project(s.projectId);
        const to = project(p.projectId);
        if (from.id === to.id) {
          insertAt(to.sectionIds, s.id, p.index);
          return;
        }
        if (from.kind !== 'project' || to.kind !== 'project') {
          throw new AppError('task.badTarget', 'Sections move only between projects');
        }
        if (from.sectionIds.length <= 1) {
          throw new AppError('section.last', 'A project keeps at least one section');
        }
        for (const tid of [...s.taskIds]) {
          const t = w.tasks[tid];
          if (!t) {
            continue;
          }
          const there = t.memberships.some((m) => m.projectId === to.id);
          // the task leaves the old project; in the new one it is in this section, unless it was there already
          t.memberships = t.memberships.flatMap((m) =>
            m.projectId !== from.id ? [m] : there ? [] : [{ projectId: to.id, sectionId: s.id }],
          );
          if (there) {
            without(s.taskIds, tid);
          } else {
            logActivity(w, { type: 'task', id: tid }, 'moved', { section: s.name, project: to.name });
            domainEvents.emit({ type: 'task.moved', taskId: tid, projectId: to.id, sectionId: s.id });
          }
        }
        without(from.sectionIds, s.id);
        s.projectId = to.id;
        insertAt(to.sectionIds, s.id, p.index);
        domainEvents.emit({ type: 'section.updated', sectionId: s.id, projectId: from.id });
        domainEvents.emit({ type: 'section.updated', sectionId: s.id, projectId: to.id });
      },
    }),
    commands.register({
      id: 'section.delete',
      title: 'commands.sectionDelete',
      palette: false,
      undoable: true,
      description: 'Deletes a section; its tasks move to moveToId (or the first other section), or are deleted when deleteTasks is true.',
      params: {
        type: 'object',
        properties: { id: { type: 'string' }, moveToId: { type: 'string' }, deleteTasks: { type: 'boolean' } },
        required: ['id'],
      },
      run: async (p: { id: Id; moveToId?: Id; deleteTasks?: boolean }) => {
        const w = ws();
        const s = need(w, 'sections', p.id);
        const proj = project(s.projectId);
        if (proj.sectionIds.length <= 1) {
          throw new AppError('section.last', 'A project keeps at least one section');
        }
        const target = p.deleteTasks ? undefined : need(w, 'sections', p.moveToId ?? proj.sectionIds.find((x) => x !== s.id));
        for (const tid of [...s.taskIds]) {
          if (target) {
            target.taskIds.push(tid);
            const m = w.tasks[tid]?.memberships.find((x) => x.projectId === proj.id);
            if (m) {
              m.sectionId = target.id;
            }
          } else {
            await commands.execute('task.delete', { id: tid });
          }
        }
        without(proj.sectionIds, s.id);
        delete w.sections[s.id];
        domainEvents.emit({ type: 'section.updated', sectionId: s.id, projectId: proj.id });
      },
    }),
    commands.register({
      id: 'field.create',
      title: 'commands.fieldCreate',
      palette: false,
      undoable: true,
      description: 'Creates a custom field (and adds it to projectId when given). Options for enum/multi_enum as names.',
      params: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          type: {
            type: 'string',
            enum: ['text', 'number', 'enum', 'multi_enum', 'date', 'people', 'formula', 'currency', 'percent', 'checkbox'],
          },
          options: { type: 'array', items: { type: 'string' } },
          projectId: PID,
          precision: { type: 'integer' },
          currency: { type: 'string' },
          formula: { type: 'string' },
          description: { type: 'string' },
        },
        required: ['name', 'type'],
      },
      run: (p: {
        name: string;
        type: CustomField['type'];
        options?: string[];
        projectId?: Id;
        precision?: number;
        currency?: string;
        formula?: string;
        description?: string;
      }) => {
        const w = ws();
        const options: EnumOption[] = (p.options ?? []).map((name, i) => ({
          id: newId(),
          name,
          color: (['green', 'yellow', 'red', 'blue', 'purple', 'orange', 'aqua', 'pink'] as Color[])[i % 8]!,
          enabled: true,
        }));
        const field = createField(nonEmpty(p.name, 'field.emptyName'), p.type, {
          options,
          precision: p.precision ?? 0,
          currency: p.currency,
          formula: p.formula,
          description: p.description ?? '',
          scope: p.projectId ? 'project' : 'library',
        });
        w.customFields[field.id] = field;
        if (p.projectId) {
          project(p.projectId).customFieldIds.push(field.id);
        }
        return field.id;
      },
    }),
    commands.register({
      id: 'field.update',
      title: 'commands.fieldUpdate',
      palette: false,
      undoable: true,
      description: 'Changes a custom field: name, description, options (full list with ids kept), precision, currency, formula, scope.',
      params: {
        type: 'object',
        properties: { id: { type: 'string' }, name: { type: 'string' }, options: { type: 'array' } },
        required: ['id'],
      },
      run: (p: Partial<CustomField> & { id: Id }) => {
        const field = need(ws(), 'customFields', p.id);
        if (p.name !== undefined) {
          field.name = nonEmpty(p.name, 'field.emptyName');
        }
        for (const key of ['description', 'precision', 'currency', 'formula', 'scope'] as const) {
          if (p[key] !== undefined) {
            (field as unknown as Record<string, unknown>)[key] = p[key];
          }
        }
        if (p.options) {
          field.options = p.options.map((o) => ({
            id: o.id || newId(),
            name: o.name,
            color: o.color ?? 'cool-gray',
            enabled: o.enabled ?? true,
          }));
        }
      },
    }),
    commands.register({
      id: 'field.delete',
      title: 'commands.fieldDelete',
      palette: false,
      undoable: true,
      description: 'Deletes a custom field and its values everywhere.',
      params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      run: (p: { id: Id }) => {
        const w = ws();
        need(w, 'customFields', p.id);
        for (const proj of Object.values(w.projects)) {
          without(proj.customFieldIds, p.id);
        }
        for (const portfolio of Object.values(w.portfolios)) {
          without(portfolio.customFieldIds, p.id);
        }
        for (const t of Object.values(w.tasks)) {
          delete t.values[p.id];
        }
        delete w.customFields[p.id];
      },
    }),
    commands.register({
      id: 'project.addField',
      title: 'commands.projectAddField',
      palette: false,
      undoable: true,
      description: 'Adds a field from the library to a project (or removes it with remove true).',
      params: {
        type: 'object',
        properties: { id: PID, fieldId: { type: 'string' }, remove: { type: 'boolean' }, index: { type: 'integer' } },
        required: ['id', 'fieldId'],
      },
      run: (p: { id: Id; fieldId: Id; remove?: boolean; index?: number }) => {
        const proj = project(p.id);
        need(ws(), 'customFields', p.fieldId);
        if (p.remove) {
          without(proj.customFieldIds, p.fieldId);
        } else {
          insertAt(proj.customFieldIds, p.fieldId, p.index);
        }
      },
    }),
    commands.register({
      id: 'tag.update',
      title: 'commands.tagUpdate',
      palette: false,
      undoable: true,
      description: 'Renames or recolours a tag.',
      params: { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' }, color: COLOR }, required: ['id'] },
      run: (p: { id: Id; name?: string; color?: Color }) => {
        const tag = need(ws(), 'tags', p.id);
        if (p.name !== undefined) {
          tag.name = nonEmpty(p.name, 'tag.emptyName');
        }
        if (p.color) {
          tag.color = p.color;
        }
      },
    }),
    commands.register({
      id: 'tag.delete',
      title: 'commands.tagDelete',
      palette: false,
      undoable: true,
      description: 'Deletes a tag and removes it from every task.',
      params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      run: (p: { id: Id }) => {
        const w = ws();
        need(w, 'tags', p.id);
        for (const t of Object.values(w.tasks)) {
          without(t.tagIds, p.id);
        }
        delete w.tags[p.id];
      },
    }),
    commands.register({
      id: 'favorite.toggle',
      title: 'commands.favoriteToggle',
      palette: false,
      undoable: true,
      description: 'Stars or unstars a project, portfolio, goal, page, tag or user (ref like "project:<id>").',
      params: { type: 'object', properties: { ref: { type: 'string' } }, required: ['ref'] },
      run: (p: { ref: string }) => {
        const w = ws();
        if (w.favorites.includes(p.ref)) {
          without(w.favorites, p.ref);
          return false;
        }
        w.favorites.push(p.ref);
        return true;
      },
    }),
    commands.register({
      id: 'favorite.move',
      title: 'commands.favoriteMove',
      palette: false,
      undoable: true,
      description: 'Moves a favourite to another position in the sidebar.',
      params: { type: 'object', properties: { ref: { type: 'string' }, index: { type: 'integer' } }, required: ['ref', 'index'] },
      run: (p: { ref: string; index: number }) => insertAt(ws().favorites, p.ref, p.index),
    }),
  ];
}
