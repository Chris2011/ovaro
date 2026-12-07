import type { PluginContext } from '@/plugin-api';
import { registerGanttCommands } from './commands';
import GanttView from './GanttView.vue';

/**
 * The Gantt view (MASTERPLAN 7.10): a task table with subtask tree next to bars, dependencies that shift the tasks
 * waiting for a moved one, the critical path, baselines and printing. It shares the time axis with the Timeline.
 */
export function activateGantt(ctx: PluginContext): void {
  registerGanttCommands(ctx);
  ctx.ui.registerProjectView({ kind: 'gantt', label: 'views.gantt', icon: 'gantt', component: GanttView, props: { ctx }, order: 55 });
}
