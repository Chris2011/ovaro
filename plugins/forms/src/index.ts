import { AppError, newId, type Form, type Id, type Plugin, type Workspace } from '@/plugin-api';
import FormBuilder from './FormBuilder.vue';
import FormFill from './FormFill.vue';
import FormsPage from './FormsPage.vue';
import de from './i18n/de.json';
import en from './i18n/en.json';
import { buildSubmission, missingRequired, type Answers } from './submission';
import WorkflowView from './WorkflowView.vue';
import pkg from '../package.json';

const FORM_PARAMS = {
  name: { type: 'string' },
  description: { type: 'string' },
  questions: {
    type: 'array',
    description: 'FormQuestion[]: id, label, help, kind, required, fieldId, options, showIf {questionId, value}',
  },
  sectionId: { type: 'string', description: 'Section new tasks go into (default: the first)' },
  assigneeId: { type: 'string', description: 'Default assignee of new tasks' },
  open: { type: 'boolean', description: 'Accepts submissions' },
} as const;

/**
 * Forms and workflow (MASTERPLAN 7.14): intake forms of a project with branching questions; each submission becomes a
 * task (answers map to name, description or custom fields). Builder at `/forms/<id>/edit`, the form itself at
 * `/forms/<id>`. The project's Workflow tab shows intake (forms, task templates, other projects), then the sections
 * with the rules that fire when tasks move there; rules open in the builder of the `rules` plugin.
 */
export const formsPlugin: Plugin = {
  manifest: {
    id: 'forms',
    name: 'forms.name',
    description: 'forms.description',
    version: pkg.version,
    icon: pkg.ovaro.icon,
    apiVersion: pkg.ovaro.apiVersion,
    package: 'automation',
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    const ws = () => ctx.workspace.get() as Workspace;
    const mutate = <R>(fn: (w: Workspace) => R): R => ctx.services.get('workspace').mutate(fn);
    const need = (w: Workspace, id: Id): Form => {
      const form = w.forms[id];
      if (!form) {
        throw new AppError('forms.notFound', 'Form not found', { id });
      }
      return form;
    };

    ctx.commands.register({
      id: 'form.create',
      title: 'forms.commands.create',
      palette: false,
      undoable: true,
      description: 'Creates a form for a project (with a name and a description question). Returns its id.',
      params: { type: 'object', properties: { projectId: { type: 'string' }, ...FORM_PARAMS }, required: ['projectId'] },
      run: (p: Partial<Form> & { projectId: Id }) =>
        mutate((w) => {
          if (!w.projects[p.projectId]) {
            throw new AppError('projects.notFound', 'Project not found', { id: p.projectId });
          }
          const form: Form = {
            id: newId(),
            projectId: p.projectId,
            name: p.name?.trim() || ctx.i18n.t('forms.untitled'),
            description: p.description ?? '',
            questions: p.questions ?? [
              { id: newId(), label: ctx.i18n.t('forms.defaults.name'), kind: 'name', required: true },
              { id: newId(), label: ctx.i18n.t('forms.defaults.description'), kind: 'description', required: false },
            ],
            sectionId: p.sectionId,
            assigneeId: p.assigneeId,
            open: p.open ?? true,
            submissions: 0,
          };
          w.forms[form.id] = form;
          return form.id;
        }),
    });
    ctx.commands.register({
      id: 'form.update',
      title: 'forms.commands.update',
      palette: false,
      undoable: true,
      description: 'Changes a form: name, description, questions, target section, default assignee, open.',
      params: { type: 'object', properties: { id: { type: 'string' }, ...FORM_PARAMS }, required: ['id'] },
      run: (p: Partial<Form> & { id: Id }) =>
        mutate((w) => {
          const form = need(w, p.id);
          for (const key of ['name', 'description', 'questions', 'sectionId', 'assigneeId', 'open'] as const) {
            if (p[key] !== undefined) {
              (form as unknown as Record<string, unknown>)[key] = p[key] === '' ? undefined : p[key];
            }
          }
          if (!form.name?.trim()) {
            form.name = ctx.i18n.t('forms.untitled');
          }
        }),
    });
    ctx.commands.register({
      id: 'form.delete',
      title: 'forms.commands.delete',
      palette: false,
      undoable: true,
      description: 'Deletes a form (tasks it created stay).',
      params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      run: (p: { id: Id }) => mutate((w) => void (need(w, p.id) && delete w.forms[p.id])),
    });
    ctx.commands.register({
      id: 'form.recordSubmission',
      title: 'forms.commands.recordSubmission',
      palette: false,
      remote: false,
      undoable: true,
      description: 'Counts a submission of a form.',
      params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      run: (p: { id: Id }) => mutate((w) => void (need(w, p.id).submissions += 1)),
    });
    ctx.commands.register({
      id: 'form.submit',
      title: 'forms.commands.submit',
      palette: false,
      undoable: true,
      description: 'Submits answers (question id → text, or a list for multi-select) to an open form: creates the task. Returns its id.',
      params: { type: 'object', properties: { id: { type: 'string' }, answers: { type: 'object' } }, required: ['id', 'answers'] },
      run: async (p: { id: Id; answers: Answers }) => {
        const form = need(ws(), p.id);
        if (!form.open) {
          throw new AppError('forms.closed', 'This form is closed');
        }
        if (missingRequired(form, p.answers).length) {
          throw new AppError('forms.missing', 'Required questions are not answered');
        }
        const s = buildSubmission(ws(), form, p.answers);
        const created = await ctx.commands.execute<Id>('task.create', {
          name: s.name,
          projectId: form.projectId,
          sectionId: form.sectionId || undefined,
          assigneeId: form.assigneeId || undefined,
          notes: s.notes,
        });
        if (!created.ok) {
          throw created.error;
        }
        for (const [fieldId, value] of Object.entries(s.values)) {
          const set = await ctx.commands.execute('task.setField', { id: created.value, fieldId, value });
          if (!set.ok) {
            throw set.error;
          }
        }
        await ctx.commands.execute('form.recordSubmission', { id: form.id });
        // rules, the inbox and the live push hear it like any other domain event
        ctx.workspace.emit({ type: 'form.submitted', formId: form.id, taskId: created.value });
        return created.value;
      },
    });
    ctx.commands.register({
      id: 'forms.openProject',
      title: 'forms.menu',
      palette: false,
      remote: false,
      description: 'Shows the forms of a project.',
      params: { type: 'object', properties: { projectId: { type: 'string' } }, required: ['projectId'] },
      run: (p: { projectId: Id }) => ctx.ui.navigate(`/forms?project=${encodeURIComponent(p.projectId)}`),
    });
    ctx.commands.register({ id: 'forms.open', title: 'forms.open', category: 'app', run: () => ctx.ui.navigate('/forms') });

    ctx.ui.registerRoute({ path: '/forms', component: FormsPage, props: { ctx }, meta: { hub: 'workflow' } });
    ctx.ui.registerRoute({ path: '/forms/:id/edit', component: FormBuilder, props: { ctx }, meta: { hub: 'workflow' } });
    // `bare`: the shell may drop rail, sidebar and top bar here (see report); the page is centred on its own anyway.
    ctx.ui.registerRoute({ path: '/forms/:id', component: FormFill, props: { ctx }, meta: { hub: 'workflow', bare: true } });
    ctx.ui.registerNavItem({ id: 'forms', hub: 'workflow', label: 'forms.nav', icon: 'form', to: '/forms', order: 20 });
    ctx.ui.registerProjectMenuItem({ id: 'forms', label: 'forms.menu', icon: 'form', command: 'forms.openProject' });
    ctx.ui.registerProjectView({
      kind: 'workflow',
      label: 'views.workflow',
      icon: 'workflow',
      component: WorkflowView,
      props: { ctx },
      order: 65,
    });
  },
};

export default formsPlugin;
