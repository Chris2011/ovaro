import { setup, type Preview } from '@storybook/vue3-vite';
import { createMemoryHistory, createRouter } from 'vue-router';
import '../src/app/styles.css';
import { i18n } from '../src/shared/i18n/i18n';
import { storyPinia } from './storyApp';

// OvButton, OvMenuItem and OvDock render router links; any path resolves to an empty page. The task widgets need pinia
// (the workspace store) and the app's texts.
setup((app) => {
  app.use(storyPinia);
  app.use(i18n);
  app.use(createRouter({ history: createMemoryHistory(), routes: [{ path: '/:path(.*)*', component: { render: () => null } }] }));
});

const preview: Preview = {
  globalTypes: {
    theme: {
      description: 'Ovaro theme',
      toolbar: { title: 'Theme', icon: 'mirror', items: ['ovaro-light', 'ovaro-dark'], dynamicTitle: true },
    },
  },
  initialGlobals: { theme: 'ovaro-light' },
  decorators: [
    (story, context) => {
      document.documentElement.dataset.theme = context.globals.theme as string;
      return { components: { story }, template: '<div class="bg-base-100 p-4 text-base-content"><story /></div>' };
    },
  ],
  parameters: { layout: 'fullscreen', controls: { expanded: true } },
};

export default preview;
