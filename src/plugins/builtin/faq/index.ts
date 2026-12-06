import { API_VERSION, type Plugin } from '@/plugin-api';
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

/**
 * The FAQ: a page with every question and answer from all plugins, grouped by plugin and searchable, each with its
 * own link (`/faq#<id>`). Plugins add theirs with `ctx.help.registerFaq`; the help ("?") lists the page, so it needs
 * no tile of its own. The coming guide (MASTERPLAN 7.18, Ovi) answers from the same entries.
 */
export const faqPlugin: Plugin = {
  manifest: {
    id: 'faq',
    name: 'faq.name',
    description: 'faq.description',
    version: '1.0.1',
    icon: 'help',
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
    ctx.ui.registerNavItem({ id: 'page', hub: 'more', label: 'faq.name', icon: 'help', to: '/faq', order: 30 });
    // category "help": the help dialog ("?") lists it
    ctx.commands.register({ id: 'faq.open', title: 'faq.open', category: 'help', run: () => ctx.ui.navigate('/faq') });
  },
};
