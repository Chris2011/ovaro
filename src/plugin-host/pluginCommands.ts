import type { Router } from 'vue-router';
import type { CommandRegistry } from '@/commands/registry';
import { AppError } from '@/shared/errors';
import type { PluginContext } from './context';
import type { PluginHost } from './host';
import { PACKAGES, type PackageId } from './packages';

/** Opens the plugins page and switches plugins on and off. */
export function registerPluginCommands(commands: CommandRegistry, router: Router, plugins: PluginHost<PluginContext>): void {
  commands.register({ id: 'app.plugins', title: 'commands.openPlugins', category: 'app', run: () => router.push('/plugins') });
  commands.register({
    id: 'plugins.setEnabled',
    title: 'commands.pluginsSetEnabled',
    palette: false,
    description: 'Switches a plugin on or off.',
    params: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Plugin id' }, enabled: { type: 'boolean' } },
      required: ['id', 'enabled'],
    },
    run: async (p: { id: string; enabled: boolean }) => {
      if (!plugins.get(p?.id)) {
        throw new AppError('plugin.notFound', 'Plugin not found', { id: String(p?.id) });
      }
      await plugins.setEnabled(p.id, !!p.enabled);
    },
  });
  commands.register({
    id: 'plugins.setPackageEnabled',
    title: 'commands.pluginsSetPackageEnabled',
    palette: false,
    description: 'Switches a whole instrument package on or off.',
    params: {
      type: 'object',
      properties: { package: { type: 'string', description: 'Package id, e.g. riffwerk' }, enabled: { type: 'boolean' } },
      required: ['package', 'enabled'],
    },
    run: async (p: { package: PackageId; enabled: boolean }) => {
      if (!PACKAGES.includes(p?.package)) {
        throw new AppError('plugin.packageNotFound', 'Package not found', { package: String(p?.package) });
      }
      await plugins.setPackageEnabled(p.package, !!p.enabled);
    },
  });
}
