import { type Plugin } from '@/plugin-api';
import { registerGanttCommands } from './commands';
import GanttView from './GanttView.vue';
import de from './i18n/de.json';
import en from './i18n/en.json';
import pkg from '../package.json';

/**
 * The Gantt view (MASTERPLAN 7.10): a task table with subtask tree next to bars, dependencies that shift the tasks
 * waiting for a moved one, the critical path, baselines and printing.
 */
export const viewGanttPlugin: Plugin = {
  manifest: {
    id: 'view-gantt',
    name: 'view-gantt.name',
    description: 'view-gantt.description',
    version: pkg.version,
    icon: pkg.ovaro.icon,
    apiVersion: pkg.ovaro.apiVersion,
    package: 'planning',
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    registerGanttCommands(ctx);
    ctx.ui.registerProjectView({ kind: 'gantt', label: 'views.gantt', icon: 'gantt', component: GanttView, props: { ctx }, order: 55 });
  },
};

export default viewGanttPlugin;
