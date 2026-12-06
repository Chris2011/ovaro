import {
  API_VERSION,
  AppError,
  dates,
  newId,
  type DomainEvent,
  type Id,
  type Plugin,
  type PluginContext,
  type Rule,
  type Workspace,
} from '@/plugin-api';
import { builder } from './builder';
import {
  MAX_ACTIONS,
  MAX_DEPTH,
  ROUND_ROBIN,
  TRIGGER_TYPES,
  planAction,
  roundRobin,
  rulesForEvent,
  timeMatches,
  type Match,
} from './engine';
import de from './i18n/de.json';
import en from './i18n/en.json';
import CustomizeRules from './CustomizeRules.vue';
import RuleDialog from './RuleDialog.vue';
import RulesPage from './RulesPage.vue';

/** A chain of rule runs: how deep it is and which rules ran in it already (loop guard). */
interface Chain {
  depth: number;
  ruleIds: ReadonlySet<Id>;
}

const TICK_MS = 5 * 60_000;
const timers: ReturnType<typeof setTimeout>[] = [];

const RULE_PARAMS = {
  name: { type: 'string' },
  enabled: { type: 'boolean' },
  trigger: { type: 'object', description: 'RuleTrigger, e.g. {"type":"task-moved","sectionId":"…"}' },
  conditions: { type: 'array', description: 'RuleCondition[]: all must hold' },
  elseActions: { type: 'array', description: 'RuleAction[] run instead when the trigger happens but a condition fails' },
  actions: {
    type: 'array',
    description: `RuleAction[] (up to ${MAX_ACTIONS}); set-assignee with userId "${ROUND_ROBIN}" assigns project members in turn`,
  },
} as const;

type RuleInput = Partial<Pick<Rule, 'name' | 'enabled' | 'trigger' | 'conditions' | 'actions' | 'elseActions'>>;

function check(p: RuleInput): void {
  if (p.trigger && !(TRIGGER_TYPES as readonly string[]).includes(p.trigger.type)) {
    throw new AppError('rules.badTrigger', 'Unknown trigger', { type: String(p.trigger.type) });
  }
  if ((p.actions && p.actions.length > MAX_ACTIONS) || (p.elseActions && p.elseActions.length > MAX_ACTIONS)) {
    throw new AppError('rules.tooManyActions', `At most ${MAX_ACTIONS} actions`);
  }
}

function registerCommands(ctx: PluginContext): void {
  const mutate = <R>(fn: (w: Workspace) => R): R => ctx.services.get('workspace').mutate(fn);
  const need = (w: Workspace, id: Id): Rule => {
    const rule = w.rules[id];
    if (!rule) {
      throw new AppError('rules.notFound', 'Rule not found', { id });
    }
    return rule;
  };

  ctx.commands.register({
    id: 'rule.create',
    title: 'rules.commands.create',
    palette: false,
    undoable: true,
    description:
      'Creates a rule in a project: when trigger happens and all conditions hold, run the actions – otherwise the elseActions, if any. Returns its id.',
    params: { type: 'object', properties: { projectId: { type: 'string' }, ...RULE_PARAMS }, required: ['projectId', 'trigger'] },
    run: (p: RuleInput & { projectId: Id }) => {
      check(p);
      return mutate((w) => {
        if (!w.projects[p.projectId]) {
          throw new AppError('projects.notFound', 'Project not found', { id: p.projectId });
        }
        const rule: Rule = {
          id: newId(),
          projectId: p.projectId,
          name: p.name?.trim() || ctx.i18n.t(`rules.triggers.${p.trigger!.type}`),
          enabled: p.enabled ?? true,
          trigger: p.trigger!,
          conditions: p.conditions ?? [],
          actions: p.actions ?? [],
          ...(p.elseActions?.length ? { elseActions: p.elseActions } : {}),
          createdById: w.meId,
          runs: 0,
          log: [],
        };
        w.rules[rule.id] = rule;
        return rule.id;
      });
    },
  });
  ctx.commands.register({
    id: 'rule.update',
    title: 'rules.commands.update',
    palette: false,
    undoable: true,
    description: 'Changes a rule: name, enabled, trigger, conditions, actions, elseActions.',
    params: { type: 'object', properties: { id: { type: 'string' }, ...RULE_PARAMS }, required: ['id'] },
    run: (p: RuleInput & { id: Id }) => {
      check(p);
      mutate((w) => {
        const rule = need(w, p.id);
        for (const key of ['name', 'enabled', 'trigger', 'conditions', 'actions', 'elseActions'] as const) {
          if (p[key] !== undefined) {
            (rule as unknown as Record<string, unknown>)[key] = p[key];
          }
        }
      });
    },
  });
  ctx.commands.register({
    id: 'rule.delete',
    title: 'rules.commands.delete',
    palette: false,
    undoable: true,
    description: 'Deletes a rule.',
    params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
    run: (p: { id: Id }) => mutate((w) => void (need(w, p.id) && delete w.rules[p.id])),
  });
  ctx.commands.register({
    id: 'rule.toggle',
    title: 'rules.commands.toggle',
    palette: false,
    undoable: true,
    description: 'Switches a rule on or off (enabled; toggles without a value).',
    params: { type: 'object', properties: { id: { type: 'string' }, enabled: { type: 'boolean' } }, required: ['id'] },
    run: (p: { id: Id; enabled?: boolean }) =>
      mutate((w) => {
        const rule = need(w, p.id);
        rule.enabled = p.enabled ?? !rule.enabled;
        return rule.enabled;
      }),
  });
  ctx.commands.register({
    id: 'rules.recordRun',
    title: 'rules.commands.recordRun',
    palette: false,
    remote: false,
    undoable: true,
    description: 'Counts a run of a rule and adds it to its log (the last 20 are kept).',
    params: {
      type: 'object',
      properties: { id: { type: 'string' }, taskId: { type: 'string' }, ok: { type: 'boolean' }, message: { type: 'string' } },
      required: ['id', 'ok'],
    },
    run: (p: { id: Id; taskId?: Id; ok: boolean; message?: string }) =>
      mutate((w) => {
        const rule = need(w, p.id);
        rule.runs += 1;
        rule.log = [{ at: new Date().toISOString(), taskId: p.taskId, ok: p.ok, message: p.message }, ...(rule.log ?? [])].slice(0, 20);
      }),
  });
  ctx.commands.register({
    id: 'rules.openBuilder',
    title: 'rules.commands.openBuilder',
    palette: false,
    remote: false,
    description: 'Opens the rule builder for a project: a new rule (for sectionId: "when moved here"), or ruleId to edit.',
    params: {
      type: 'object',
      properties: { projectId: { type: 'string' }, sectionId: { type: 'string' }, ruleId: { type: 'string' } },
      required: ['projectId'],
    },
    run: (p: { projectId: Id; sectionId?: Id; ruleId?: Id }) => {
      Object.assign(builder, { projectId: p.projectId, sectionId: p.sectionId ?? '', ruleId: p.ruleId ?? '', preset: '', open: true });
    },
  });
  ctx.commands.register({
    id: 'rules.openProject',
    title: 'rules.menu',
    palette: false,
    remote: false,
    description: 'Shows the rules of a project.',
    params: { type: 'object', properties: { projectId: { type: 'string' } }, required: ['projectId'] },
    run: (p: { projectId: Id }) => ctx.ui.navigate(`/rules?project=${encodeURIComponent(p.projectId)}`),
  });
  ctx.commands.register({ id: 'rules.open', title: 'rules.open', category: 'app', run: () => ctx.ui.navigate('/rules') });
}

/**
 * Rules (MASTERPLAN 7.14): when something happens to a task of a project (trigger) and the checks pass (conditions),
 * do something (actions) – through the core commands, one undo step per run. Time-based triggers (overdue, due soon,
 * schedules) are checked on start and every 5 minutes.
 */
export const rulesPlugin: Plugin = {
  manifest: {
    id: 'rules',
    name: 'rules.name',
    description: 'rules.description',
    version: '1.0.1',
    icon: 'rules',
    apiVersion: API_VERSION,
    builtin: true,
    package: 'automation',
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    registerCommands(ctx);
    const ws = () => ctx.workspace.get() as Workspace;

    // Round-robin rotation per rule, kept in plugin storage.
    const rotation: Record<Id, number> = {};
    void ctx.storage.get<Record<Id, number>>('rotation', {}).then((stored) => Object.assign(rotation, { ...stored, ...rotation }));

    let chain: Chain | undefined;
    let queue = Promise.resolve();
    const enqueue = (job: () => Promise<void>) => {
      queue = queue.then(job).catch((error: unknown) => ctx.log.error(error));
    };

    ctx.commands.register({
      id: 'rules.run',
      title: 'rules.commands.run',
      palette: false,
      remote: false,
      undoable: true,
      description: 'Runs the actions of a rule on a task now (branch "else": its otherwise actions; one undo step) and logs the run.',
      params: {
        type: 'object',
        properties: { ruleId: { type: 'string' }, taskId: { type: 'string' }, branch: { type: 'string', enum: ['then', 'else'] } },
        required: ['ruleId', 'taskId'],
      },
      run: async (p: { ruleId: Id; taskId: Id; branch?: 'then' | 'else' }) => {
        const w = ws();
        const rule = w.rules[p.ruleId];
        const task = w.tasks[p.taskId];
        if (!rule || !task) {
          throw new AppError('rules.notFound', 'Rule or task not found', { id: p.ruleId });
        }
        const errors: string[] = [];
        for (const action of p.branch === 'else' ? (rule.elseActions ?? []) : rule.actions) {
          let assignee: Id | undefined;
          if (action.type === 'set-assignee' && action.userId === ROUND_ROBIN) {
            const pick = roundRobin(w.projects[rule.projectId]?.memberIds ?? [], rotation[rule.id] ?? 0);
            rotation[rule.id] = pick.next;
            assignee = pick.userId;
            void ctx.storage.set('rotation', { ...rotation });
          }
          for (const step of planAction(action, task.id, { today: dates.today(), taskName: task.name, assignee })) {
            if ('toast' in step) {
              ctx.ui.toast({ kind: 'info', text: 'rules.notify', params: { rule: rule.name, text: step.toast } });
              continue;
            }
            if (step.optional && !ctx.commands.list().some((c) => c.id === step.command && c.enabled)) {
              ctx.ui.toast({ kind: 'info', text: 'rules.aiUnavailable', params: { rule: rule.name } });
              continue;
            }
            const result = await ctx.commands.execute(step.command, step.params);
            if (!result.ok) {
              errors.push(`${action.type}: ${result.error.message}`);
            }
          }
        }
        await ctx.commands.execute('rules.recordRun', {
          id: rule.id,
          taskId: task.id,
          ok: !errors.length,
          message: errors.join('; ') || undefined,
        });
      },
    });

    const runAll = async (matches: Match[], c: Chain) => {
      for (const m of matches) {
        const previous = chain;
        chain = c;
        try {
          await ctx.commands.execute('rules.run', { ruleId: m.rule.id, taskId: m.taskId, branch: m.branch });
        } finally {
          chain = previous;
        }
      }
    };

    const handle = async (event: DomainEvent, parent: Chain | undefined) => {
      const depth = (parent?.depth ?? 0) + 1;
      const matches = rulesForEvent(ws(), event, parent?.ruleIds);
      if (!matches.length) {
        return;
      }
      if (depth > MAX_DEPTH) {
        ctx.log.warn('rule chain too deep, stopped', event);
        return;
      }
      await runAll(matches, { depth, ruleIds: new Set([...(parent?.ruleIds ?? []), ...matches.map((m) => m.rule.id)]) });
    };

    // After the command that emitted the event has finished: each rule run is its own undo step.
    const onEvent = (event: DomainEvent) => {
      if (!Object.keys(ws().rules).length) {
        return;
      }
      const parent = chain;
      setTimeout(() => enqueue(() => handle(event, parent)), 0);
    };
    ctx.workspace.on(onEvent);

    // Runs the rules for an event handed over from outside (the remote API, tests); plugins use ctx.workspace.emit.
    ctx.commands.register({
      id: 'rules.trigger',
      title: 'rules.commands.trigger',
      palette: false,
      remote: false,
      description: 'Runs the rules for a domain event, e.g. {"type":"form.submitted","formId":"…","taskId":"…"}.',
      params: { type: 'object', properties: { event: { type: 'object' } }, required: ['event'] },
      run: (p: { event: DomainEvent }) => onEvent(p.event),
    });

    const tick = async () => {
      const fired = new Set(await ctx.storage.get<string[]>('fired', []));
      const lastRuns = await ctx.storage.get<Record<Id, string>>('scheduleRuns', {});
      const { matches, keys, scheduled } = timeMatches(ws(), new Date(), fired, lastRuns);
      if (keys.length) {
        await ctx.storage.set('fired', [...fired, ...keys].slice(-2000));
      }
      if (scheduled.length) {
        await ctx.storage.set('scheduleRuns', { ...lastRuns, ...Object.fromEntries(scheduled.map((id) => [id, dates.today()])) });
      }
      await runAll(matches, { depth: 1, ruleIds: new Set(matches.map((m) => m.rule.id)) });
    };
    timers.push(setTimeout(() => enqueue(tick), 3000));
    timers.push(setInterval(() => enqueue(tick), TICK_MS));

    ctx.ui.registerRoute({ path: '/rules', component: RulesPage, props: { ctx }, meta: { hub: 'workflow' } });
    ctx.ui.registerNavItem({ id: 'rules', hub: 'workflow', label: 'rules.nav', icon: 'rules', to: '/rules', order: 10 });
    ctx.ui.registerProjectMenuItem({ id: 'rules', label: 'rules.menu', icon: 'rules', command: 'rules.openProject' });
    ctx.ui.registerCustomizeSection({ id: 'rules', component: CustomizeRules, props: { ctx }, order: 10 });
    // Hosts the builder dialog on every page, so other views (Workflow tab) can open it in place.
    ctx.ui.registerCornerItem({ id: 'builder', component: RuleDialog, props: { ctx } });
  },
  deactivate() {
    timers.splice(0).forEach((t) => {
      clearTimeout(t);
      clearInterval(t);
    });
  },
};
