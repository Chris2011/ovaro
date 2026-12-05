import { createPinia } from 'pinia';
import { createApp, ref, type Component } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import { createCommandRunner } from '@/commands/commandRunner';
import { installKeybindings } from '@/commands/keybindings';
import { CommandRegistry } from '@/commands/registry';
import { startFormats } from '@/formats/startFormats';
import { registerHelpCommands } from '@/help/helpCommands';
import { registerPaletteCommands } from '@/palette/paletteCommands';
import type { PluginContext } from '@/plugin-host/context';
import type { Plugin } from '@/plugin-host/host';
import { startPlugins } from '@/plugin-host/pluginManager';
import { registerProjectPageCommands } from '@/projects/projectPageCommands';
import { registerSettingsCommands } from '@/settings/settingsCommands';
import { startSettings } from '@/settings/startSettings';
import { registerShellCommands } from '@/shell/shellCommands';
import { i18n } from '@/shared/i18n/i18n';
import { OvaroDb } from '@/shared/storage/db';
import { startCompletionToast } from '@/task/completionToast';
import { registerTaskPaneCommands } from '@/task/taskPaneCommands';
import { startTours } from '@/tours/startTours';
import { registerProjectCommands } from '@/workspace/projectCommands';
import { startWorkspace } from '@/workspace/startWorkspace';
import { registerTaskCommands } from '@/workspace/taskCommands';
import { registerWorkspaceCommands } from '@/workspace/workspaceCommands';
import { provideWorkspaceService } from '@/workspace/workspaceService';
import { setServices, type Services } from './services';

export interface StartOptions {
  root: Component;
  routes: Parameters<typeof createRouter>[0]['routes'];
  plugins: Plugin<PluginContext>[];
  mount?: string | Element;
  /** IndexedDB name (tests use their own). */
  dbName?: string;
}

/**
 * Only wires the features together and mounts the app. Each feature sets itself up (settings, workspace,
 * plugins …); logic does not belong here.
 */
export async function startApp(options: StartOptions): Promise<Services> {
  const app = createApp(options.root);
  app.use(createPinia());
  app.use(i18n);
  const router = createRouter({ history: createWebHistory(import.meta.env.BASE_URL), routes: options.routes });
  const db = new OvaroDb(options.dbName);

  const settings = await startSettings(db);
  const session = await startWorkspace(db, { get: () => settings.lastWorkspaceId, set: (id) => (settings.lastWorkspaceId = id) });
  const { store, history } = session;
  const commands = new CommandRegistry((label, fn, silent) => history.transact(label, fn, silent));
  const paletteOpen = ref(false);
  const paletteQuery = ref('');
  const helpOpen = ref(false);
  const tours = startTours(router, settings);

  registerWorkspaceCommands(commands, session);
  registerTaskCommands(commands, store);
  registerProjectCommands(commands, store);
  provideWorkspaceService(store, history, (ws) => session.importWorkspace(ws));
  registerPaletteCommands(commands, paletteOpen, paletteQuery, router, store);
  registerHelpCommands(commands, helpOpen);
  registerSettingsCommands(commands, router, settings);
  registerShellCommands(commands, router, settings);
  registerTaskPaneCommands(commands, router, store, settings);
  startCompletionToast(commands, store);
  registerProjectPageCommands(commands, router, store);
  startFormats(commands, session, router);

  // Before app.use(router): plugins add routes that the first URL may need.
  const plugins = await startPlugins({ plugins: options.plugins, commands, router, db, settings, getWorkspace: () => store.ws });

  const services: Services = {
    app,
    router,
    commands,
    history,
    session,
    plugins,
    db,
    paletteOpen,
    paletteQuery,
    helpOpen,
    tours,
    run: createCommandRunner(commands),
  };
  setServices(services);
  app.use(router);
  installKeybindings(commands);
  await router.isReady();
  app.mount(options.mount ?? '#app');
  return services;
}
