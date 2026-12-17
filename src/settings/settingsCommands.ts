import type { Router } from 'vue-router';
import type { CommandRegistry } from '@/commands/registry';
import { AppError } from '@/shared/errors';
import { SIDEBAR_SORTS, type SidebarSort } from '@/shell/sidebarSort';
import { toast } from '@/toast/toasts';
import { isDarkTheme, SIDEBAR_WIDTH, type ThemeChoice, type UiMode, type useSettings } from './settingsStore';

const MODES: UiMode[] = ['simple', 'pro'];
const THEME_CHOICES: ThemeChoice[] = ['system', 'light', 'dark'];

/**
 * Settings commands: open the page, mode, theme and the view projects open in. The UI calls these instead of changing the
 * store directly, so the palette, shortcuts and (later) REST/MCP can do the same.
 */
export function registerSettingsCommands(commands: CommandRegistry, router: Router, settings: ReturnType<typeof useSettings>): void {
  const setMode = (mode: UiMode) => {
    if (!MODES.includes(mode)) {
      throw new AppError('app.invalidMode', 'Unknown mode', { mode: String(mode) });
    }
    settings.mode = mode;
  };

  commands.register({
    id: 'app.settings',
    title: 'commands.settings',
    category: 'app',
    keybinding: 'Mod+,',
    run: () => router.push('/settings'),
  });
  commands.register({
    id: 'app.setMode',
    title: 'commands.setMode',
    palette: false,
    description: 'Switches between simple and pro mode.',
    params: { type: 'object', properties: { mode: { type: 'string', enum: MODES } }, required: ['mode'] },
    run: (p: { mode: UiMode }) => setMode(p?.mode),
  });
  commands.register({
    id: 'app.toggleMode',
    title: 'commands.toggleMode',
    category: 'app',
    run: () => {
      setMode(settings.mode === 'simple' ? 'pro' : 'simple');
      toast({ kind: 'info', text: settings.mode === 'pro' ? 'mode.nowPro' : 'mode.nowSimple' });
    },
  });
  commands.register({
    id: 'app.setTheme',
    title: 'commands.setTheme',
    palette: false,
    description: 'Sets the appearance: follow the system, light or dark.',
    params: { type: 'object', properties: { theme: { type: 'string', enum: THEME_CHOICES } }, required: ['theme'] },
    run: (p: { theme: ThemeChoice }) => {
      if (!THEME_CHOICES.includes(p?.theme)) {
        throw new AppError('app.invalidTheme', 'Unknown theme', { theme: String(p?.theme) });
      }
      settings.theme = p.theme;
    },
  });
  commands.register({
    id: 'app.setDefaultView',
    title: 'commands.setDefaultView',
    palette: false,
    description:
      'Sets the view a project opens in, e.g. "list" or "board"; an empty string opens its first tab. A project without that view opens its first tab.',
    params: { type: 'object', properties: { view: { type: 'string' } }, required: ['view'] },
    run: (p: { view: string }) => {
      settings.defaultView = String(p?.view ?? '');
    },
  });
  commands.register({
    id: 'app.setCompleteShortcut',
    title: 'commands.setCompleteShortcut',
    palette: false,
    description: 'Turns on or off that Ctrl+Enter (Cmd+Enter on a Mac) completes the open task. Off by default.',
    params: { type: 'object', properties: { on: { type: 'boolean' } }, required: ['on'] },
    run: (p: { on: boolean }) => {
      settings.completeShortcut = !!p?.on;
    },
  });
  commands.register({
    id: 'app.setConfirmDelete',
    title: 'commands.setConfirmDelete',
    palette: false,
    description: 'Turns on or off that Ovaro asks before it deletes a task. On by default.',
    params: { type: 'object', properties: { on: { type: 'boolean' } }, required: ['on'] },
    run: (p: { on: boolean }) => {
      settings.confirmDelete = !!p?.on;
    },
  });
  commands.register({
    id: 'app.setSidebarSort',
    title: 'commands.setSidebarSort',
    palette: false,
    description:
      'Sets how the sidebar orders favorites and projects: "name" (A-Z, default), "newest" (newest first) or "added" (in the order they were added).',
    params: { type: 'object', properties: { sort: { type: 'string', enum: [...SIDEBAR_SORTS] } }, required: ['sort'] },
    run: (p: { sort: SidebarSort }) => {
      if (!SIDEBAR_SORTS.includes(p?.sort)) {
        throw new AppError('app.invalidSort', 'Unknown sort', { sort: String(p?.sort) });
      }
      settings.sidebarSort = p.sort;
    },
  });
  commands.register({
    id: 'app.setSidebarWidth',
    title: 'commands.setSidebarWidth',
    palette: false,
    description: `Sets the width of the sidebar in pixels (${SIDEBAR_WIDTH.min}–${SIDEBAR_WIDTH.max}, default ${SIDEBAR_WIDTH.initial}); values outside are clamped.`,
    params: {
      type: 'object',
      properties: { width: { type: 'number', minimum: SIDEBAR_WIDTH.min, maximum: SIDEBAR_WIDTH.max } },
      required: ['width'],
    },
    run: (p: { width: number }) => {
      if (!Number.isFinite(p?.width)) {
        throw new AppError('app.invalidWidth', 'Width is no number', { width: String(p?.width) });
      }
      settings.sidebarWidth = Math.round(Math.min(SIDEBAR_WIDTH.max, Math.max(SIDEBAR_WIDTH.min, p.width)));
    },
  });
  commands.register({
    id: 'app.toggleTheme',
    title: 'commands.toggleTheme',
    category: 'app',
    run: () => {
      settings.theme = isDarkTheme() ? 'light' : 'dark';
    },
  });
}
