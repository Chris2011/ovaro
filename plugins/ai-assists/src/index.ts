import { defineAsyncComponent } from 'vue';
import { AppError, COLORS, dates, newId, type Plugin, type PluginContext, type Workspace } from '@/plugin-api';
import de from './i18n/de.json';
import en from './i18n/en.json';
import { PROMPTS, parseLines, parsePlan, parseStatus, projectFacts, taskFacts, type ProjectPlan } from './prompts';
import pkg from '../package.json';

/**
 * AI helpers (MASTERPLAN 7.17) on top of the AI assistant's model: summarise a task, suggest subtasks, rewrite a
 * description, draft a project status, plan a project from a brief – and **AI teammates**: people you assign tasks to;
 * they work on them with the model, answer in the comments and hand the task back. Every change still goes through
 * commands (undoable); nothing changes without the user's click except a teammate's comment and hand-back.
 */
export const aiAssistsPlugin: Plugin = {
  manifest: {
    id: 'ai-assists',
    name: 'ai-assists.name',
    description: 'ai-assists.description',
    version: pkg.version,
    icon: pkg.ovaro.icon,
    apiVersion: pkg.ovaro.apiVersion,
    package: 'ai',
    dependsOn: ['ai-assistant'],
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    const ai = ctx.services.get('ai');
    const ws = () => ctx.workspace.get() as Workspace;
    const task = (id: string) => {
      const t = ws().tasks[id];
      if (!t) {
        throw new AppError('tasks.notFound', 'Task not found', { id });
      }
      return t;
    };
    const ready = () => ai.ready();
    const ID = { type: 'object' as const, properties: { taskId: { type: 'string' as const } }, required: ['taskId'] };

    ctx.commands.register({
      id: 'ai-assists.summarize',
      title: 'ai-assists.summarize',
      palette: false,
      readOnly: true,
      when: ready,
      params: ID,
      description: 'Summarises a task with its comments (AI).',
      run: (p: { taskId: string }) => ai.complete(PROMPTS.summarize(taskFacts(ws(), task(p.taskId)))),
    });
    ctx.commands.register({
      id: 'ai-assists.improve',
      title: 'ai-assists.improve',
      palette: false,
      readOnly: true,
      when: ready,
      params: ID,
      description: 'Drafts a clearer task description (AI); does not change the task.',
      run: (p: { taskId: string }) => ai.complete(PROMPTS.improve(taskFacts(ws(), task(p.taskId)))),
    });
    ctx.commands.register({
      id: 'ai-assists.suggestSubtasks',
      title: 'ai-assists.suggestSubtasks',
      palette: false,
      readOnly: true,
      when: ready,
      params: ID,
      description: 'Suggests subtask names for a task (AI); does not create them.',
      run: async (p: { taskId: string }) => parseLines(await ai.complete(PROMPTS.subtasks(taskFacts(ws(), task(p.taskId))))),
    });
    ctx.commands.register({
      id: 'ai-assists.draftStatus',
      title: 'ai-assists.status.menu',
      palette: false,
      readOnly: true,
      when: ready,
      params: { type: 'object', properties: { projectId: { type: 'string' } }, required: ['projectId'] },
      description: 'Drafts a status update of a project from its data (AI); does not post it.',
      run: async (p: { projectId: string }) =>
        parseStatus(await ai.complete(PROMPTS.status(projectFacts(ws(), p.projectId, dates.today())))),
    });
    ctx.commands.register({
      id: 'ai-assists.draftPlan',
      title: 'ai-assists.plan.title',
      palette: false,
      readOnly: true,
      when: ready,
      params: { type: 'object', properties: { brief: { type: 'string' } }, required: ['brief'] },
      description: 'Drafts a project plan (sections and tasks) from a brief (AI); does not create it.',
      run: async (p: { brief: string }) => {
        const plan = parsePlan(await ai.complete(PROMPTS.project(p.brief), { json: true }));
        if (!plan) {
          throw new AppError('ai-assists.badPlan', 'The model did not answer with a plan');
        }
        return plan;
      },
    });
    ctx.commands.register({
      id: 'ai-assists.createPlan',
      title: 'ai-assists.plan.create',
      palette: false,
      undoable: true,
      params: { type: 'object', properties: { plan: { type: 'object' } }, required: ['plan'] },
      description: 'Creates a project from a plan {name, sections:[{name, tasks:[{name, days}]}]}. Returns its id.',
      run: async (p: { plan: ProjectPlan }) => {
        const r = await ctx.commands.execute<string>('project.create', {
          name: p.plan.name,
          sections: p.plan.sections.map((s) => s.name),
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
        });
        if (!r.ok) {
          throw r.error;
        }
        const project = ws().projects[r.value]!;
        for (const [i, section] of p.plan.sections.entries()) {
          for (const t of section.tasks) {
            await ctx.commands.execute('task.create', {
              name: t.name,
              sectionId: project.sectionIds[i],
              dueOn: t.days ? dates.addDays(dates.today(), t.days) : undefined,
            });
          }
        }
        return r.value;
      },
    });
    ctx.ui.registerTaskSection({
      id: 'ai',
      order: 50,
      component: defineAsyncComponent(() => import('./AiTaskSection.vue')),
      props: { ctx },
    });
    ctx.ui.registerRoute({
      path: '/ai-assists/plan',
      component: () => import('./PlanProjectView.vue'),
      props: { ctx },
      meta: { hub: 'work' },
    });
    ctx.ui.registerRoute({
      path: '/ai-assists/status/:projectId',
      component: () => import('./StatusDraftView.vue'),
      props: { ctx },
      meta: { hub: 'work' },
    });
    ctx.ui.registerRoute({
      path: '/ai-assists/teammates',
      component: () => import('./TeammatesView.vue'),
      props: { ctx },
      meta: { hub: 'people' },
    });
    ctx.ui.registerNavItem({
      id: 'teammates',
      hub: 'people',
      label: 'ai-assists.teammates.title',
      icon: 'bot',
      to: '/ai-assists/teammates',
      order: 30,
    });
    ctx.commands.register({
      id: 'ai-assists.openPlan',
      title: 'ai-assists.plan.menu',
      category: 'ai',
      remote: false,
      run: () => ctx.ui.navigate('/ai-assists/plan'),
    });
    ctx.commands.register({
      id: 'ai-assists.openStatus',
      title: 'ai-assists.status.menu',
      palette: false,
      remote: false,
      params: { type: 'object', properties: { projectId: { type: 'string' } } },
      run: (p: { projectId?: string; id?: string }) => ctx.ui.navigate(`/ai-assists/status/${p.projectId ?? p.id}`),
    });
    ctx.ui.registerCreateItem({ id: 'plan', label: 'ai-assists.plan.menu', icon: 'ai', command: 'ai-assists.openPlan' });
    ctx.ui.registerProjectMenuItem({ id: 'status', label: 'ai-assists.status.menu', icon: 'ai', command: 'ai-assists.openStatus' });

    registerTeammates(ctx, ws, ai);
  },
};

function registerTeammates(ctx: PluginContext, ws: () => Workspace, ai: { ready(): boolean; complete(prompt: string): Promise<string> }) {
  ctx.commands.register({
    id: 'ai-assists.createTeammate',
    title: 'ai-assists.teammates.add',
    palette: false,
    undoable: true,
    params: {
      type: 'object',
      properties: { name: { type: 'string' }, instructions: { type: 'string' } },
      required: ['name', 'instructions'],
    },
    description: 'Adds an AI teammate: tasks assigned to it are worked on by the AI with these instructions.',
    run: async (p: { name: string; instructions: string }) => {
      const r = await ctx.commands.execute<string>('user.create', { name: p.name, email: '', title: 'AI teammate' });
      if (!r.ok) {
        throw r.error;
      }
      ctx.services.get('workspace').mutate((w) => (w.users[r.value]!.ai = { instructions: p.instructions }));
      return r.value;
    },
  });
  ctx.commands.register({
    id: 'ai-assists.teammateReply',
    title: 'ai-assists.teammates.reply',
    palette: false,
    remote: false,
    undoable: true,
    params: {
      type: 'object',
      properties: { taskId: { type: 'string' }, userId: { type: 'string' }, text: { type: 'string' }, handBackTo: { type: 'string' } },
      required: ['taskId', 'userId', 'text'],
    },
    run: async (p: { taskId: string; userId: string; text: string; handBackTo?: string }) => {
      ctx.services.get('workspace').mutate((w) => {
        const id = newId();
        w.stories[id] = {
          id,
          target: { type: 'task', id: p.taskId },
          kind: 'comment',
          authorId: p.userId,
          text: p.text,
          createdAt: new Date().toISOString(),
          likes: [],
        };
      });
      if (p.handBackTo && ws().users[p.handBackTo]) {
        await ctx.commands.execute('task.update', { id: p.taskId, assigneeId: p.handBackTo });
      }
    },
  });
  ctx.workspace.on((event) => {
    if (event.type !== 'task.assigned' || !event.assigneeId) {
      return;
    }
    const teammate = ws().users[event.assigneeId];
    const t = ws().tasks[event.taskId];
    if (!teammate?.ai || !t) {
      return;
    }
    const handBackTo = event.previousId && !ws().users[event.previousId]?.ai ? event.previousId : t.createdById;
    // after the assigning command finished: the reply is its own undo step
    setTimeout(async () => {
      let text: string;
      try {
        text = ai.ready()
          ? await ai.complete(PROMPTS.teammate(teammate.ai!.instructions, taskFacts(ws(), t)))
          : ctx.i18n.t('ai-assists.teammates.notReady');
      } catch (error) {
        text = ctx.i18n.t('ai-assists.teammates.failed', { detail: error instanceof Error ? error.message : String(error) });
      }
      await ctx.commands.execute('ai-assists.teammateReply', { taskId: t.id, userId: teammate.id, text, handBackTo });
      ctx.ui.toast({ kind: 'info', text: 'ai-assists.teammates.done', params: { name: teammate.name, task: t.name } });
    }, 50);
  });
}

export default aiAssistsPlugin;
