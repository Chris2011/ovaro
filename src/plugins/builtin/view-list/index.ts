import { API_VERSION, type Plugin } from '@/plugin-api';
import de from './i18n/de.json';
import en from './i18n/en.json';
import ListView from './ListView.vue';

/**
 * The List view (MASTERPLAN 7.5): a spreadsheet of tasks grouped by section (or assignee, due date, field), with
 * sorting, filters, columns, inline editing, drag and drop and bulk edit. Offered for projects and My tasks.
 */
export const viewListPlugin: Plugin = {
  manifest: {
    id: 'view-list',
    name: 'view-list.name',
    description: 'view-list.description',
    version: '1.0.1',
    icon: 'list',
    apiVersion: API_VERSION,
    builtin: true,
    package: 'planning',
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    ctx.ui.registerProjectView({
      kind: 'list',
      label: 'views.list',
      icon: 'list',
      component: ListView,
      props: { ctx },
      order: 10,
      myTasks: true,
    });
  },
};
