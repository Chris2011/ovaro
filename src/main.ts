import '@/app/styles.css';
import App from '@/app/App.vue';
import { registerServiceWorker } from '@/app/pwa';
import { startApp } from '@/app/startApp';
import { showAppSkeleton } from '@/shell/appSkeleton';
import { builtinPlugins } from './plugins';

// the demo on the web (`vite build --mode demo`): its own plugins and data, no service worker
const DEMO = import.meta.env.MODE === 'demo';

const hideSkeleton = showAppSkeleton();
if (!DEMO) {
  registerServiceWorker();
}
const demo = DEMO ? Promise.all([import('./plugins/demo'), import('@/demo/startDemo')]) : undefined;
void (async () => {
  const loaded = await demo;
  const services = await startApp({
    root: App,
    plugins: loaded ? loaded[0].demoPlugins : builtinPlugins,
    dbName: loaded?.[1].DEMO_DB,
    routes: [
      { path: '/', redirect: '/home' },
      { path: '/my-tasks/:view?', name: 'my-tasks', component: () => import('@/projects/MyTasksPage.vue'), meta: { hub: 'work' } },
      { path: '/projects', name: 'projects', component: () => import('@/projects/ProjectsBrowse.vue'), meta: { hub: 'work' } },
      { path: '/projects/:id/:view?', name: 'project', component: () => import('@/projects/ProjectPage.vue'), meta: { hub: 'work' } },
      { path: '/people/:id?', name: 'people', component: () => import('@/people/PeoplePage.vue'), meta: { hub: 'people' } },
      { path: '/teams/:id', name: 'team', component: () => import('@/people/TeamPage.vue'), meta: { hub: 'people' } },
      { path: '/data', name: 'data', component: () => import('@/formats/DataPage.vue'), meta: { hub: 'more' } },
      { path: '/plugins', name: 'plugins', component: () => import('@/plugin-host/PluginsView.vue'), meta: { hub: 'more' } },
      { path: '/settings', name: 'settings', component: () => import('@/settings/SettingsView.vue'), meta: { hub: 'more' } },
      { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/shell/NotFoundView.vue') },
    ],
  });
  await loaded?.[1].startDemo(services);
})()
  .then(hideSkeleton)
  .catch((error: unknown) => {
    hideSkeleton();
    console.error('[ovaro] start failed', error);
    document.body.innerHTML = '<p style="font:16px system-ui;padding:2rem">Ovaro could not start. Please reload the page.</p>';
  });
