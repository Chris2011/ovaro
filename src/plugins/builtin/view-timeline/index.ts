import { API_VERSION, type Plugin } from '@/plugin-api';
import de from './i18n/de.json';
import en from './i18n/en.json';
import TimelineView from './TimelineView.vue';

/**
 * The Timeline view (MASTERPLAN 7.10): bars from start to due on a zoomable time axis, grouped by section, with
 * milestones, dependency arrows drawn by dragging, conflict highlight and unscheduled tasks.
 */
export const viewTimelinePlugin: Plugin = {
  manifest: {
    id: 'view-timeline',
    name: 'view-timeline.name',
    description: 'view-timeline.description',
    version: '1.0.0',
    apiVersion: API_VERSION,
    builtin: true,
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
  },
};
