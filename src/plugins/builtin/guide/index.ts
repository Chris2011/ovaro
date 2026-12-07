import { defineAsyncComponent, watch } from 'vue';
import { API_VERSION, type Disposable, type Plugin } from '@/plugin-api';
import { createGuide } from './guide';
import de from './i18n/de.json';
import en from './i18n/en.json';

/** Questions about Ovaro itself; the other plugins bring their own. */
const QUESTIONS = [
  'data',
  'workspaces',
  'backup',
  'import',
  'shortcuts',
  'subtasks',
  'multihome',
  'myTasks',
  'teammates',
  'undo',
  'plugins',
  'offline',
] as const;

let stop: (() => void) | undefined;

/**
 * Help: the FAQ and Ovi.
 *
 * The FAQ: a page with every question and answer from all plugins, grouped by plugin and searchable, each with its
 * own link (`/faq#<id>`). Plugins add theirs with `ctx.help.registerFaq`; the help ("?") lists the page.
 *
 * Ovi, Ovaro's guide (MASTERPLAN 7.18): a friendly round check-mark in the corner. Like the paper-clip assistants of
 * old office suites he notices things – overdue tasks, a project without a status update, tasks without an owner – and
 * offers to help, but never takes over: one small bubble, "Not now" and "Don't show again" always there, three levels
 * of chattiness. His menu explains the open page, gives a daily brief, a keyboard tip and answers questions (help
 * search, or the AI assistant when it is set up).
 */
export const guidePlugin: Plugin = {
  manifest: {
    id: 'guide',
    name: 'guide.pluginName',
    description: 'guide.description',
    version: '1.1.0',
    icon: 'smile',
    apiVersion: API_VERSION,
    builtin: true,
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    ctx.glossary.registerTerm({ id: 'faq', title: 'faq.terms.faq.title', text: 'faq.terms.faq.text' });
    for (const id of QUESTIONS) {
      ctx.help.registerFaq({ id: `faq.${id}`, question: `faq.questions.${id}.question`, answer: `faq.questions.${id}.answer` });
    }
    ctx.ui.registerRoute({ path: '/faq', component: () => import('./FaqView.vue'), props: { ctx }, meta: { hub: 'more' } });
    ctx.ui.registerNavItem({ id: 'faq', hub: 'more', label: 'faq.name', icon: 'help', to: '/faq', order: 30 });
    // category "help": the help dialog ("?") lists it
    ctx.commands.register({ id: 'faq.open', title: 'faq.open', category: 'help', run: () => ctx.ui.navigate('/faq') });

    const guide = createGuide(ctx);
    stop = () => guide.voice.dispose();
    for (const id of ['who', 'quiet', 'brief']) {
      ctx.help.registerFaq({ id: `guide.${id}`, question: `guide.faq.${id}.question`, answer: `guide.faq.${id}.answer` });
    }
    ctx.ui.registerSettingsSection({
      id: 'ovi',
      order: 40,
      component: defineAsyncComponent(() => import('./OviSetting.vue')),
      props: { guide },
    });
    ctx.commands.register({
      id: 'guide.toggle',
      title: 'guide.toggle',
      category: 'help',
      run: () => {
        guide.shown.value = !guide.shown.value;
      },
    });
    ctx.commands.register({
      id: 'guide.brief',
      title: 'guide.brief',
      category: 'help',
      readOnly: true,
      description: 'The daily brief of the current user: overdue, due today, due soon, waiting, approvals.',
      run: async () => {
        const { dailyBrief } = await import('./suggest');
        const b = dailyBrief(ctx.workspace.get() as never);
        return Object.fromEntries(
          Object.entries(b).map(([k, tasks]) => [k, tasks.map((x) => ({ id: x.id, name: x.name, dueOn: x.dueOn }))]),
        );
      },
    });
    let corner: Disposable | undefined;
    watch(
      guide.shown,
      (shown) => {
        corner?.dispose();
        corner = shown
          ? ctx.ui.registerCornerItem({
              id: 'ovi',
              component: defineAsyncComponent(() => import('./OviCorner.vue')),
              props: { ctx, guide },
            })
          : undefined;
      },
      { immediate: true },
    );
  },
  deactivate() {
    stop?.();
    stop = undefined;
  },
};
