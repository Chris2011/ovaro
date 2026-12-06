import {
  API_VERSION,
  AppError,
  dates,
  newId,
  type Bundle,
  type Color,
  type CustomField,
  type Id,
  type Plugin,
  type Template,
  type Workspace,
} from '@/plugin-api';
import { applyBundle, capture, detachBundle } from './bundle';
import BundlesPage from './BundlesPage.vue';
import CustomizeBundles from './CustomizeBundles.vue';
import FieldsPage from './FieldsPage.vue';
import de from './i18n/de.json';
import en from './i18n/en.json';
import {
  applyProjectTemplate,
  snapshotProject,
  snapshotTask,
  taskTemplateSteps,
  type ProjectTemplateData,
  type TaskTemplateData,
} from './snapshot';
import TemplatesPage from './TemplatesPage.vue';

/** A field as the field library edits it. */
export interface FieldInput {
  id?: Id;
  name: string;
  type: CustomField['type'];
  description?: string;
  options?: { id?: Id; name: string; color: Color; enabled?: boolean }[];
  precision?: number;
  currency?: string;
  formula?: string;
}

/**
 * Templates (MASTERPLAN 7.14): project templates (sections, tasks, subtasks, fields, tags, dependencies, relative
 * dates) from "Save as template", used to start new projects in one undo step; task templates for new tasks and the
 * rules action; the field library of custom fields; and bundles – fields, sections and rules several projects share,
 * kept in step by applying the bundle again.
 */
export const templatesPlugin: Plugin = {
  manifest: {
    id: 'templates',
    name: 'templates.name',
    description: 'templates.description',
    version: '1.0.1',
    icon: 'layers',
    apiVersion: API_VERSION,
    builtin: true,
    package: 'automation',
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    const ws = () => ctx.workspace.get() as Workspace;
    const mutate = <R>(fn: (w: Workspace) => R): R => ctx.services.get('workspace').mutate(fn);
    const need = (w: Workspace, id: Id): Template => {
      const template = w.templates[id];
      if (!template) {
        throw new AppError('templates.notFound', 'Template not found', { id });
      }
      return template;
    };
    const add = (kind: Template['kind'], name: string, description: string, data: unknown): Id =>
      mutate((w) => {
        const template: Template = {
          id: newId(),
          kind,
          name: name.trim() || ctx.i18n.t('templates.untitled'),
          description,
          data,
          createdById: w.meId,
          createdAt: new Date().toISOString(),
        };
        w.templates[template.id] = template;
        return template.id;
      });
    const run = async <R>(id: string, params: unknown): Promise<R> => {
      const r = await ctx.commands.execute<R>(id, params);
      if (!r.ok) {
        throw r.error;
      }
      return r.value;
    };

    ctx.commands.register({
      id: 'template.saveProject',
      title: 'templates.commands.saveProject',
      palette: false,
      undoable: true,
      description:
        'Saves a project as a project template; dates become days from the project start (base "start") or from today. Returns its id.',
      params: {
        type: 'object',
        properties: {
          projectId: { type: 'string' },
          name: { type: 'string' },
          description: { type: 'string' },
          base: { type: 'string', enum: ['start', 'today'] },
        },
        required: ['projectId'],
      },
      run: (p: { projectId: Id; name?: string; description?: string; base?: 'start' | 'today' }) => {
        const project = ws().projects[p.projectId];
        if (!project || project.kind !== 'project') {
          throw new AppError('projects.notFound', 'Project not found', { id: p.projectId });
        }
        const base = p.base ?? (project.startOn ? 'start' : 'today');
        return add('project', p.name ?? project.name, p.description ?? project.description, snapshotProject(ws(), p.projectId, base));
      },
    });
    ctx.commands.register({
      id: 'template.apply',
      title: 'templates.commands.apply',
      palette: false,
      undoable: true,
      description: 'Creates a new project from a project template, with dates shifted to startOn (default today). Returns the project id.',
      params: {
        type: 'object',
        properties: { templateId: { type: 'string' }, name: { type: 'string' }, startOn: { type: 'string', description: 'YYYY-MM-DD' } },
        required: ['templateId', 'name'],
      },
      run: (p: { templateId: Id; name: string; startOn?: string }) =>
        mutate((w) => {
          const template = need(w, p.templateId);
          if (template.kind !== 'project') {
            throw new AppError('templates.wrongKind', 'Not a project template');
          }
          const name = p.name?.trim();
          if (!name) {
            throw new AppError('project.emptyName', 'Text must not be empty');
          }
          return applyProjectTemplate(w, template.data as ProjectTemplateData, { name, startOn: p.startOn || dates.today() });
        }),
    });
    ctx.commands.register({
      id: 'template.create',
      title: 'templates.commands.create',
      palette: false,
      undoable: true,
      description:
        'Creates a task template: data {notes, assigneeId, dueOffset (days from the day it is used), values, tagIds, subtasks [{name, notes, assigneeId, dueOffset}]}. Returns its id.',
      params: {
        type: 'object',
        properties: { name: { type: 'string' }, description: { type: 'string' }, data: { type: 'object' } },
        required: ['name'],
      },
      run: (p: { name: string; description?: string; data?: Partial<TaskTemplateData> }) =>
        add('task', p.name, p.description ?? '', { notes: '', values: {}, tagIds: [], subtasks: [], ...p.data } satisfies TaskTemplateData),
    });
    ctx.commands.register({
      id: 'template.saveTask',
      title: 'templates.commands.saveTask',
      palette: false,
      undoable: true,
      description: 'Saves a task (description, assignee, due date, fields, tags, subtasks) as a task template. Returns its id.',
      params: { type: 'object', properties: { taskId: { type: 'string' }, name: { type: 'string' } }, required: ['taskId'] },
      run: (p: { taskId: Id; name?: string }) => {
        const task = ws().tasks[p.taskId];
        if (!task) {
          throw new AppError('tasks.notFound', 'Task not found', { id: p.taskId });
        }
        return add('task', p.name ?? task.name, '', snapshotTask(ws(), p.taskId));
      },
    });
    ctx.commands.register({
      id: 'template.update',
      title: 'templates.commands.update',
      palette: false,
      undoable: true,
      description: 'Renames a template or changes its description or data.',
      params: {
        type: 'object',
        properties: { id: { type: 'string' }, name: { type: 'string' }, description: { type: 'string' }, data: { type: 'object' } },
        required: ['id'],
      },
      run: (p: { id: Id; name?: string; description?: string; data?: unknown }) =>
        mutate((w) => {
          const template = need(w, p.id);
          if (p.name?.trim()) {
            template.name = p.name.trim();
          }
          if (p.description !== undefined) {
            template.description = p.description;
          }
          if (p.data !== undefined) {
            template.data = p.data;
          }
        }),
    });
    ctx.commands.register({
      id: 'template.delete',
      title: 'templates.commands.delete',
      palette: false,
      undoable: true,
      description: 'Deletes a template.',
      params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      run: (p: { id: Id }) => mutate((w) => void (need(w, p.id) && delete w.templates[p.id])),
    });
    ctx.commands.register({
      id: 'template.applyTask',
      title: 'templates.commands.applyTask',
      palette: false,
      undoable: true,
      description:
        'Applies a task template to taskId (adds what it lacks), or creates a new task from it in projectId/sectionId. Returns the task id.',
      params: {
        type: 'object',
        properties: {
          templateId: { type: 'string' },
          taskId: { type: 'string' },
          projectId: { type: 'string' },
          sectionId: { type: 'string' },
        },
        required: ['templateId'],
      },
      run: async (p: { templateId: Id; taskId?: Id; projectId?: Id; sectionId?: Id }) => {
        const template = need(ws(), p.templateId);
        if (template.kind !== 'task') {
          throw new AppError('templates.wrongKind', 'Not a task template');
        }
        const taskId = p.taskId ?? (await run<Id>('task.create', { name: template.name, projectId: p.projectId, sectionId: p.sectionId }));
        const task = ws().tasks[taskId];
        if (!task) {
          throw new AppError('tasks.notFound', 'Task not found', { id: taskId });
        }
        for (const step of taskTemplateSteps(ws(), template.data as TaskTemplateData, task)) {
          await run(step.command, step.params);
        }
        return taskId;
      },
    });
    ctx.commands.register({
      id: 'templates.saveField',
      title: 'templates.commands.saveField',
      palette: false,
      undoable: true,
      description: 'Creates (no id) or changes a custom field of the library, options with their colours included. Returns its id.',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          type: { type: 'string' },
          description: { type: 'string' },
          options: { type: 'array', description: '[{id?, name, color, enabled?}]' },
          precision: { type: 'integer' },
          currency: { type: 'string' },
          formula: { type: 'string' },
        },
        required: ['name', 'type'],
      },
      run: async (p: FieldInput) => {
        const { id, options, type, ...rest } = p;
        const fieldId = id ?? (await run<Id>('field.create', { ...rest, type }));
        await run('field.update', { id: fieldId, ...rest, ...(options ? { options } : {}) });
        return fieldId;
      },
    });
    ctx.commands.register({
      id: 'templates.saveProjectAsTemplate',
      title: 'templates.saveAsTemplate',
      palette: false,
      remote: false,
      description: 'Saves a project as a template (from the project menu).',
      params: { type: 'object', properties: { projectId: { type: 'string' } }, required: ['projectId'] },
      run: async (p: { projectId: Id }) => {
        const r = await ctx.commands.execute('template.saveProject', { projectId: p.projectId });
        ctx.ui.toast(
          r.ok
            ? { kind: 'success', text: 'templates.savedToast', params: { name: ws().projects[p.projectId]?.name ?? '' } }
            : { kind: 'error', text: r.error.message },
        );
      },
    });
    ctx.commands.register({ id: 'templates.open', title: 'templates.open', category: 'app', run: () => ctx.ui.navigate('/templates') });
    ctx.commands.register({
      id: 'templates.openFields',
      title: 'templates.openFields',
      category: 'app',
      run: () => ctx.ui.navigate('/templates/fields'),
    });

    registerBundleCommands(ctx);
    ctx.ui.registerCustomizeSection({ id: 'bundles', component: CustomizeBundles, props: { ctx }, order: 20 });
    ctx.ui.registerRoute({ path: '/templates', component: TemplatesPage, props: { ctx }, meta: { hub: 'workflow' } });
    ctx.ui.registerRoute({ path: '/templates/bundles', component: BundlesPage, props: { ctx }, meta: { hub: 'workflow' } });
    ctx.ui.registerNavItem({
      id: 'bundles',
      hub: 'workflow',
      label: 'templates.bundles.nav',
      icon: 'briefcase',
      to: '/templates/bundles',
      order: 45,
    });
    ctx.ui.registerRoute({ path: '/templates/fields', component: FieldsPage, props: { ctx }, meta: { hub: 'workflow' } });
    ctx.ui.registerNavItem({ id: 'templates', hub: 'workflow', label: 'templates.nav', icon: 'layers', to: '/templates', order: 30 });
    ctx.ui.registerNavItem({
      id: 'fields',
      hub: 'workflow',
      label: 'templates.fieldsNav',
      icon: 'field',
      to: '/templates/fields',
      order: 40,
    });
    ctx.ui.registerProjectMenuItem({
      id: 'save',
      label: 'templates.saveAsTemplate',
      icon: 'layers',
      command: 'templates.saveProjectAsTemplate',
    });
  },
};

/** Bundle commands: create one from a project, apply it, update every project from one, take a project out, delete. */
function registerBundleCommands(ctx: Parameters<Plugin['activate']>[0]): void {
  const mutate = <R>(change: (ws: Workspace) => R): R => ctx.services.get('workspace').mutate(change);
  const need = (ws: Workspace, id: Id): Bundle => {
    const bundle = ws.bundles?.[id];
    if (!bundle) {
      throw new AppError('templates.bundleNotFound', 'Bundle not found', { id });
    }
    return bundle;
  };
  const project = (ws: Workspace, id: Id) => {
    if (!ws.projects[id]) {
      throw new AppError('projects.notFound', 'Project not found', { id });
    }
  };
  const ID = { type: 'string', description: 'Bundle id' } as const;
  const PROJECT = { type: 'string', description: 'Project id' } as const;

  ctx.commands.register({
    id: 'bundle.create',
    title: 'templates.commands.bundleCreate',
    palette: false,
    undoable: true,
    description: "Makes a bundle from a project's fields, section names and rules; the project is its first member. Returns its id.",
    params: { type: 'object', properties: { projectId: PROJECT, name: { type: 'string' } }, required: ['projectId'] },
    run: (p: { projectId: Id; name?: string }) =>
      mutate((ws) => {
        project(ws, p.projectId);
        const bundle: Bundle = {
          id: newId(),
          name: p.name?.trim() || ws.projects[p.projectId]!.name,
          ...capture(ws, p.projectId),
          projectIds: [],
          createdAt: new Date().toISOString(),
        };
        (ws.bundles ??= {})[bundle.id] = bundle;
        applyBundle(ws, bundle, p.projectId, newId);
        return bundle.id;
      }),
  });
  ctx.commands.register({
    id: 'bundle.apply',
    title: 'templates.commands.bundleApply',
    palette: false,
    undoable: true,
    description: 'Applies a bundle to a project: adds its missing fields and sections, replaces the rules it added before.',
    params: { type: 'object', properties: { id: ID, projectId: PROJECT }, required: ['id', 'projectId'] },
    run: (p: { id: Id; projectId: Id }) =>
      mutate((ws) => {
        project(ws, p.projectId);
        return applyBundle(ws, need(ws, p.id), p.projectId, newId);
      }),
  });
  ctx.commands.register({
    id: 'bundle.update',
    title: 'templates.commands.bundleUpdate',
    palette: false,
    undoable: true,
    description: 'Renames a bundle, or takes its content anew from one of its projects (fromProjectId) and applies it to all of them.',
    params: { type: 'object', properties: { id: ID, name: { type: 'string' }, fromProjectId: PROJECT }, required: ['id'] },
    run: (p: { id: Id; name?: string; fromProjectId?: Id }) =>
      mutate((ws) => {
        const bundle = need(ws, p.id);
        if (p.name?.trim()) {
          bundle.name = p.name.trim();
        }
        if (p.fromProjectId) {
          project(ws, p.fromProjectId);
          Object.assign(bundle, capture(ws, p.fromProjectId));
          for (const id of [...bundle.projectIds]) {
            applyBundle(ws, bundle, id, newId);
          }
        }
      }),
  });
  ctx.commands.register({
    id: 'bundle.detach',
    title: 'templates.commands.bundleDetach',
    palette: false,
    undoable: true,
    description: 'Takes a project out of a bundle; what the bundle added stays in the project.',
    params: { type: 'object', properties: { id: ID, projectId: PROJECT }, required: ['id', 'projectId'] },
    run: (p: { id: Id; projectId: Id }) => mutate((ws) => detachBundle(ws, need(ws, p.id), p.projectId)),
  });
  ctx.commands.register({
    id: 'bundle.delete',
    title: 'templates.commands.bundleDelete',
    palette: false,
    undoable: true,
    description: 'Deletes a bundle; its projects keep what it added.',
    params: { type: 'object', properties: { id: ID }, required: ['id'] },
    run: (p: { id: Id }) =>
      mutate((ws) => {
        const bundle = need(ws, p.id);
        for (const id of [...bundle.projectIds]) {
          detachBundle(ws, bundle, id);
        }
        delete ws.bundles![p.id];
      }),
  });
}
