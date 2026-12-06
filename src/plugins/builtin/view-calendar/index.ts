import { API_VERSION, type Plugin } from '@/plugin-api';
import CalendarView from './CalendarView.vue';
import de from './i18n/de.json';
import en from './i18n/en.json';

/**
 * The Calendar view (MASTERPLAN 7.7): tasks on their due dates in a month or week grid, drag to reschedule, click a
 * day to add, unscheduled tasks in a drawer. For projects and My tasks.
 */
export const viewCalendarPlugin: Plugin = {
  manifest: {
    id: 'view-calendar',
    name: 'view-calendar.name',
    description: 'view-calendar.description',
    version: '1.0.1',
    icon: 'calendar',
    apiVersion: API_VERSION,
    builtin: true,
    package: 'planning',
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    ctx.ui.registerProjectView({
      kind: 'calendar',
      label: 'views.calendar',
      icon: 'calendar',
      component: CalendarView,
      props: { ctx },
      order: 40,
      myTasks: true,
    });
  },
};
