import { defineStore } from 'pinia';
import { useColorMode, watchDeep } from '@vueuse/core';
import { ref, shallowRef, watch } from 'vue';
import type { SidebarSort } from '@/shell/sidebarSort';
/** Simple mode hides jargon and details; pro mode shows everything. */
export type UiMode = 'simple' | 'pro';

export type ThemeChoice = 'system' | 'light' | 'dark';

/** Width of the sidebar in px: what a drag may reach, and where it starts. */
export const SIDEBAR_WIDTH = { min: 200, max: 480, initial: 240 } as const;

export const THEMES = { light: 'ovaro-light', dark: 'ovaro-dark' } as const;

export const useSettings = defineStore('settings', () => {
  const theme = shallowRef<ThemeChoice>('system');
  const mode = shallowRef<UiMode>('simple');
  const disabledPlugins = ref<string[]>([]);
  /** The workspace that was open last (workspace/startWorkspace). */
  const lastWorkspaceId = shallowRef<string | null>(null);
  /** Sidebar next to the rail hidden (Tab+O). */
  const sidebarCollapsed = shallowRef(false);
  /** Tours that ran or were skipped; they do not start by themselves again. */
  const seenTours = ref<string[]>([]);
  /** The view a project opens in when the address names none ('' = its first tab). */
  const defaultView = shallowRef('list');
  /** Ctrl+Enter (⌘+Enter) completes the open task – off by default, so it never fires by accident. */
  const completeShortcut = shallowRef(false);
  /** Project groups folded in the sidebar (team id, `none`, `source:<app>`). */
  const collapsedGroups = ref<string[]>([]);
  /** Ask before a task is deleted. */
  const confirmDelete = shallowRef(true);
  /** Order of favourites and projects in the sidebar. */
  const sidebarSort = shallowRef<SidebarSort>('name');
  /** Width of the sidebar in px (desktop; on a phone it is an overlay of fixed width). */
  const sidebarWidth = shallowRef<number>(SIDEBAR_WIDTH.initial);
  return {
    theme,
    mode,
    disabledPlugins,
    seenTours,
    lastWorkspaceId,
    sidebarCollapsed,
    defaultView,
    completeShortcut,
    confirmDelete,
    collapsedGroups,
    sidebarSort,
    sidebarWidth,
  };
});

type SettingsStore = ReturnType<typeof useSettings>;

interface SettingsRepo {
  all(): Promise<Record<string, unknown>>;
  set(key: string, value: unknown): Promise<void>;
}

const PERSISTED = [
  'theme',
  'mode',
  'disabledPlugins',
  'seenTours',
  'lastWorkspaceId',
  'sidebarCollapsed',
  'defaultView',
  'completeShortcut',
  'confirmDelete',
  'collapsedGroups',
  'sidebarSort',
  'sidebarWidth',
] as const;

/** Loads stored settings into the store and writes every later change back. */
export async function bindSettings(store: SettingsStore, repo: SettingsRepo): Promise<void> {
  const state = store.$state as unknown as Record<string, unknown>;
  try {
    const stored = await repo.all();
    for (const key of PERSISTED) {
      if (key in stored) {
        state[key] = stored[key];
      }
    }
  } catch (error) {
    console.warn('[ovaro] settings could not be loaded, using defaults', error);
  }
  for (const key of PERSISTED) {
    watchDeep(
      () => state[key],
      // JSON round trip: plain values, no Vue proxies.
      (value) => void repo.set(key, JSON.parse(JSON.stringify(value))).catch(() => undefined),
    );
  }
}

export const isDarkTheme = (): boolean => document.documentElement.dataset.theme === THEMES.dark;

/** Keeps the daisyUI theme on <html> in sync with the theme choice and the OS setting. */
export function applyTheme(store: SettingsStore): void {
  // The store is the source of truth, so VueUse must not keep its own copy in localStorage.
  const colorMode = useColorMode({ attribute: 'data-theme', modes: { light: THEMES.light, dark: THEMES.dark }, storageKey: null });
  watch(
    () => store.theme,
    (theme) => {
      colorMode.value = theme === 'system' ? 'auto' : theme;
    },
    { immediate: true },
  );
  watch(
    colorMode.state,
    (state) => document.querySelector('meta[name="theme-color"]')?.setAttribute('content', state === 'dark' ? '#131828' : '#ffffff'),
    { immediate: true },
  );
}
