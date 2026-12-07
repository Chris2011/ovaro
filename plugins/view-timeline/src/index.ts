import { type Plugin } from '@/plugin-api';
import { activateGantt } from './gantt';
import de from './i18n/de.json';
import en from './i18n/en.json';
import TimelineView from './TimelineView.vue';
import pkg from '../package.json';

/**
 * Timeline and Gantt (MASTERPLAN 7.10), two project views on one time axis. The Timeline: bars from start to due,
 * grouped by section, with milestones, dependency arrows drawn by dragging, conflict highlight and unscheduled tasks.
 * The Gantt view: see `gantt/`.
 */
export const viewTimelinePlugin: Plugin = {
  manifest: {
    id: 'view-timeline',
    name: 'view-timeline.name',
    description: 'view-timeline.description',
    version: pkg.version,
    icon: pkg.ovaro.icon,
    apiVersion: pkg.ovaro.apiVersion,
    package: 'planning',
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    ctx.ui.registerProjectView({
      kind: 'timeline',
      label: 'views.timeline',
      icon: 'timeline',
      component: TimelineView,
      props: { ctx },
      order: 50,
    });
    activateGantt(ctx);
  },
};

export default viewTimelinePlugin;
