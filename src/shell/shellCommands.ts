import { shallowRef } from 'vue';
import type { Router } from 'vue-router';
import type { CommandRegistry } from '@/commands/registry';
import type { useSettings } from '@/settings/settingsStore';
import { hubItems, type Hub } from './slots';

/** The hub whose sidebar is shown; follows the page (`meta.hub`) and the rail. */
export const activeHub = shallowRef<Hub>('work');
/** The Create menu of the top bar. */
export const createMenuOpen = shallowRef(false);

/** Navigation and layout commands (with the reference app's Tab shortcuts). */
export function registerShellCommands(commands: CommandRegistry, router: Router, settings: ReturnType<typeof useSettings>): void {
  router.afterEach((to, from) => {
    const hub = (to.meta.hub as Hub | undefined) ?? undefined;
    if (hub) {
      activeHub.value = hub;
    }
    // On phones the sidebar lies over the page: close it once a page was chosen.
    if (window.innerWidth < 768 && to.path !== from.path) {
      settings.sidebarCollapsed = true;
    }
  });
  if (window.innerWidth < 768) {
    settings.sidebarCollapsed = true;
  }
  const go = (id: string, title: string, path: string, keybinding?: string) =>
    commands.register({
      id,
      title,
      category: 'navigate',
      keybinding,
      readOnly: true,
      description: `Opens ${path}.`,
      run: () => router.push(path),
    });
  go('nav.home', 'commands.goHome', '/home', 'Tab+H');
  go('nav.myTasks', 'commands.goMyTasks', '/my-tasks', 'Tab+Z');
  go('nav.inbox', 'commands.goInbox', '/inbox', 'Tab+I');
  go('nav.projects', 'commands.goProjects', '/projects');
  go('nav.people', 'commands.goPeople', '/people');
  go('nav.plugins', 'commands.goPlugins', '/plugins');
  commands.register({
    id: 'nav.toggleSidebar',
    title: 'commands.toggleSidebar',
    category: 'view',
    keybinding: 'Tab+O',
    run: () => {
      settings.sidebarCollapsed = !settings.sidebarCollapsed;
    },
  });
  commands.register({
    id: 'nav.toggleProjectGroup',
    title: 'commands.toggleProjectGroup',
    palette: false,
    remote: false,
    params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
    run: (p: { id: string }) => {
      const folded = settings.collapsedGroups;
      settings.collapsedGroups = folded.includes(p.id) ? folded.filter((x) => x !== p.id) : [...folded, p.id];
    },
  });
  commands.register({
    id: 'nav.openHub',
    title: 'commands.openHub',
    palette: false,
    remote: false,
    params: { type: 'object', properties: { hub: { type: 'string' } }, required: ['hub'] },
    run: async (p: { hub: Hub }) => {
      activeHub.value = p.hub;
      // a hub opens with its first entry, so the page always matches the sidebar
      const first = hubItems(p.hub)[0];
      if (first && router.currentRoute.value.path !== first.to) {
        await router.push(first.to);
      }
      // after the navigation: on phones it closes the sidebar, but a hub was chosen to see its entries
      settings.sidebarCollapsed = false;
    },
  });
  commands.register({
    id: 'app.create',
    title: 'commands.createMenu',
    category: 'app',
    run: () => {
      createMenuOpen.value = !createMenuOpen.value;
    },
  });
}
