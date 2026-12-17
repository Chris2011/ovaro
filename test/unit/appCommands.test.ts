import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { createRouter, createMemoryHistory } from 'vue-router';
import { CommandRegistry } from '@/commands/registry';
import type { PluginContext } from '@/plugin-host/context';
import { PluginHost } from '@/plugin-host/host';
import { registerPluginCommands } from '@/plugin-host/pluginCommands';
import { registerSettingsCommands } from '@/settings/settingsCommands';
import { useSettings } from '@/settings/settingsStore';
import { sortSidebar } from '@/shell/sidebarSort';

function setup() {
  const commands = new CommandRegistry();
  const settings = useSettings();
  const plugins = new PluginHost<PluginContext>({ apiVersion: 1, createContext: () => ({}) as PluginContext });
  plugins.register({ manifest: { id: 'demo', name: 'Demo', version: '1.0.0', apiVersion: 1 }, activate: () => undefined });
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: {} }] });
  registerSettingsCommands(commands, router, settings);
  registerPluginCommands(commands, router, plugins);
  return { commands, settings, plugins };
}

describe('feature commands', () => {
  beforeEach(() => setActivePinia(createPinia()));

  it('settings: set mode and theme, reject unknown values', async () => {
    const { commands, settings } = setup();
    await commands.execute('app.setMode', { mode: 'pro' });
    await commands.execute('app.setTheme', { theme: 'dark' });
    expect(settings.mode).toBe('pro');
    expect(settings.theme).toBe('dark');
    const bad = await commands.execute('app.setMode', { mode: 'expert' });
    expect(bad.ok || bad.error.code).toBe('app.invalidMode');
  });

  it('sidebar sort: name by default, set through a command, unknown values refused', async () => {
    const { commands, settings } = setup();
    expect(settings.sidebarSort).toBe('name');
    await commands.execute('app.setSidebarSort', { sort: 'newest' });
    expect(settings.sidebarSort).toBe('newest');
    const bad = await commands.execute('app.setSidebarSort', { sort: 'random' });
    expect(bad.ok || bad.error.code).toBe('app.invalidSort');
    const items = [
      { name: 'beta', createdAt: '2026-01-02' },
      { name: 'Project 10', createdAt: '2026-01-03' },
      { name: 'Alpha', createdAt: '2026-01-01' },
      { name: 'Project 9', createdAt: '2026-01-04' },
    ];
    expect(sortSidebar(items, 'name').map((i) => i.name)).toEqual(['Alpha', 'beta', 'Project 9', 'Project 10']);
    expect(sortSidebar(items, 'newest').map((i) => i.name)).toEqual(['Project 9', 'Project 10', 'beta', 'Alpha']);
    expect(sortSidebar(items, 'added')).toEqual(items);
  });

  it('sidebar width: set through a command, kept within its limits', async () => {
    const { commands, settings } = setup();
    expect(settings.sidebarWidth).toBe(240);
    await commands.execute('app.setSidebarWidth', { width: 321.6 });
    expect(settings.sidebarWidth).toBe(322);
    await commands.execute('app.setSidebarWidth', { width: 5000 });
    expect(settings.sidebarWidth).toBe(480);
    await commands.execute('app.setSidebarWidth', { width: 10 });
    expect(settings.sidebarWidth).toBe(200);
    const bad = await commands.execute('app.setSidebarWidth', { width: 'wide' });
    expect(bad.ok || bad.error.code).toBe('app.invalidWidth');
  });

  it('plugin host: switch plugins through a command', async () => {
    const { commands, plugins } = setup();
    await plugins.activateAll();
    await commands.execute('plugins.setEnabled', { id: 'demo', enabled: false });
    expect(plugins.get('demo')?.state).toBe('disabled');
    const missing = await commands.execute('plugins.setEnabled', { id: 'ghost', enabled: true });
    expect(missing.ok || missing.error.code).toBe('plugin.notFound');
  });
});
