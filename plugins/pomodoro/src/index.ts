import type { Plugin } from '@/plugin-api';
import pkg from '../package.json';
import de from './i18n/de.json';
import en from './i18n/en.json';
import PomodoroTimer from './PomodoroTimer.vue';

/** Pomodoro timer – an installable plugin package: a timer in the corner (see plugins/README.md). */
const plugin: Plugin = {
  manifest: {
    id: pkg.ovaro.id,
    name: 'pomodoro.name',
    description: 'pomodoro.description',
    version: pkg.version,
    icon: pkg.ovaro.icon,
    apiVersion: pkg.ovaro.apiVersion,
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    ctx.ui.registerCornerItem({ id: 'timer', component: PomodoroTimer, props: { ctx }, order: 10 });
  },
};

export default plugin;
