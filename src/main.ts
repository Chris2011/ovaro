import '@/app/styles.css';
import App from '@/app/App.vue';
import { registerServiceWorker } from '@/app/pwa';
import { startApp } from '@/app/startApp';
import type { Backend } from '@/backend/backend';
import { connectServer } from '@/backend/serverBackend';
import { startSignIn } from '@/backend/startSignIn';
import { showAppSkeleton } from '@/shell/appSkeleton';
import { builtinPlugins } from './plugins';

// the demo (`vite build --mode demo` on the web, `npm run dev` locally): its own plugins and data in memory, no
// server, no sign-in, no service worker
const DEMO = import.meta.env.MODE === 'demo';
/** `npm run dev:mine`: my own Ovaro on this computer, with every plugin of the repository. */
const MINE = import.meta.env.MODE === 'mine';

const hideSkeleton = showAppSkeleton();
if (!DEMO) {
  registerServiceWorker();
}
const demo = DEMO ? Promise.all([import('./plugins/demo'), import('@/demo/startDemo')]) : undefined;
/** The demo keeps its data in memory; Ovaro itself on its server – after the sign-in (ADR-010). */
async function backendOf(loaded: Awaited<typeof demo>): Promise<Backend | undefined> {
  if (loaded) {
    return loaded[1].demoBackend();
  }
  try {
    return await connectServer();
  } catch {
    startSignIn(true);
    throw new Error('the Ovaro server is not reachable');
  }
}

void (async () => {
  const loaded = await demo;
  const backend = await backendOf(loaded);
  if (!backend) {
    startSignIn();
    return;
  }
  const services = await startApp({
    root: App,
    plugins: loaded ? loaded[0].demoPlugins : MINE ? (await import('./plugins/mine')).minePlugins : builtinPlugins,
    backend,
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
  if (!loaded) {
    // workspaces this browser kept before the server: offer to upload them
    void import('@/backend/localData').then((m) => m.offerLocalData(services.commands));
  }
})()
  .then(hideSkeleton)
  .catch((error: unknown) => {
    hideSkeleton();
    console.error('[ovaro] start failed', error);
    document.body.innerHTML = '<p style="font:16px system-ui;padding:2rem">Ovaro could not start. Please reload the page.</p>';
  });
