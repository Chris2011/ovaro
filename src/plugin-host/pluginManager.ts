import type { Router } from 'vue-router';
import type { CommandRegistry } from '@/commands/registry';
import type { Workspace } from '@/workspace/types';
import type { useSettings } from '@/settings/settingsStore';
import { errorText } from '@/shared/i18n/i18n';
import type { Backend } from '@/backend/backend';
import { toast } from '@/toast/toasts';
import { API_VERSION, createPluginContext, type PluginContext } from './context';
import { PluginHost, type Plugin } from './host';
import { startExternalPlugins } from './externalPlugins';
import { registerPluginCommands } from './pluginCommands';
import { createPluginStorage } from './pluginStorage';

export interface PluginManagerDeps {
  plugins: Plugin<PluginContext>[];
  commands: CommandRegistry;
  router: Router;
  backend: Backend;
  settings: ReturnType<typeof useSettings>;
  getWorkspace(): Workspace;
}

/**
 * Creates the plugin host, registers the plugins and their commands, keeps the list of switched-off
 * plugins in the settings and activates everything. Plugins add routes, so call it before the router resolves.
 */
export async function startPlugins({ plugins: list, commands, router, backend, settings, getWorkspace }: PluginManagerDeps) {
  const plugins = new PluginHost<PluginContext>({
    apiVersion: API_VERSION,
    createContext: (manifest, track) =>
      createPluginContext({ commands, router, getWorkspace, storageFor: (id) => createPluginStorage(backend, id) }, manifest, track),
    isDisabled: (id) => settings.disabledPlugins.includes(id),
    onError: (id, error) => toast({ kind: 'error', text: 'errors.pluginFailed', params: { id, detail: errorText(error) } }),
  });
  for (const plugin of list) {
    try {
      plugins.register(plugin);
    } catch (error) {
      console.error('[ovaro] plugin rejected', error);
    }
  }
  plugins.changed.on(() => {
    const disabled = plugins
      .list()
      .filter((p) => p.state === 'disabled')
      .map((p) => p.manifest.id);
    // each activation reports a change: store only a list that really differs (it goes to the server)
    if (disabled.join() !== settings.disabledPlugins.join()) {
      settings.disabledPlugins = disabled;
    }
  });
  registerPluginCommands(commands, router, plugins);
  // installed plugins (from a URL or file) after the core ones, so ids of core plugins win
  await startExternalPlugins(backend, plugins, commands).catch((error: unknown) => console.error('[ovaro] installed plugins', error));
  await plugins.activateAll();
  return plugins;
}
