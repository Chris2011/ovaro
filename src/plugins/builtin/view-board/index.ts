import { API_VERSION, type Plugin } from '@/plugin-api';
import BoardView from './BoardView.vue';
import de from './i18n/de.json';
import en from './i18n/en.json';

/** The Board view (MASTERPLAN 7.6): sections as columns, cards dragged between them. For projects and My tasks. */
export const viewBoardPlugin: Plugin = {
  manifest: {
    id: 'view-board',
    name: 'view-board.name',
    description: 'view-board.description',
    version: '1.0.1',
    icon: 'board',
    apiVersion: API_VERSION,
    builtin: true,
    package: 'planning',
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    ctx.ui.registerProjectView({
      kind: 'board',
      label: 'views.board',
      icon: 'board',
      component: BoardView,
      props: { ctx },
      order: 20,
      myTasks: true,
    });
  },
};
