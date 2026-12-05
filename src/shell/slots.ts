import { shallowReactive, type Component } from 'vue';
import { byOrder, contribute, type UiContribution } from '@/shared/contributions';
import type { Disposable } from '@/shared/events';
import type { Project } from '@/workspace/types';

/**
 * Places in the shell that plugins fill (MASTERPLAN 5.3): sidebar entries per hub, project tabs, blocks of the task
 * pane, entries of the Create menu. Plugins add to them through `ctx.ui.register…`; disposing removes the entry.
 */

/** The hubs of the left rail, in order. */
export const HUBS = ['work', 'workflow', 'strategy', 'knowledge', 'people', 'more'] as const;
export type Hub = (typeof HUBS)[number];

export interface NavItem {
  id: string;
  hub: Hub;
  /** i18n key or plain text. */
  label: string;
  /** Icon name of `OvIcon`. */
  icon: string;
  to: string;
  order?: number;
  /** Small number next to the label (e.g. unread notifications), reactive. */
  badge?: () => number;
  pluginId?: string;
}

export interface ProjectView {
  /** `list`, `board` … – also the URL segment `/projects/<id>/<kind>`. */
  kind: string;
  label: string;
  icon: string;
  /** Gets props `project` (the project) and `ctx`-free services through `useServices()` inside core, or `ctx` from the plugin. */
  component: Component;
  props?: Record<string, unknown>;
  order?: number;
  /** Also offered for My tasks. */
  myTasks?: boolean;
  /** Also offered for portfolios (component gets `portfolio`). */
  portfolio?: boolean;
  /** Only for the projects this says yes to, e.g. a repository tab only for projects linked to a repository. */
  when?: (project: Project) => boolean;
  pluginId?: string;
}

/** A block in the task pane below the fields (subtasks, time tracking, proofing …). Gets prop `task`. */
export type TaskSection = UiContribution;

/** A block in a project's "Customize" panel below fields and tabs (rules, bundles …). Gets prop `project`. */
export type CustomizeSection = UiContribution;

export interface CreateItem {
  id: string;
  label: string;
  icon: string;
  /** Command run when chosen. */
  command: string;
  order?: number;
  pluginId?: string;
}

export const navItems = shallowReactive<NavItem[]>([]);

/** The core's own sidebar entries; plugins add theirs to `navItems`. */
const CORE_NAV: NavItem[] = [
  { id: 'core.my-tasks', hub: 'work', label: 'nav.myTasks', icon: 'check-circle', to: '/my-tasks', order: 20 },
  { id: 'core.projects', hub: 'work', label: 'nav.projects', icon: 'board', to: '/projects', order: 30 },
  { id: 'core.people', hub: 'people', label: 'nav.people', icon: 'users', to: '/people', order: 10 },
  { id: 'core.data', hub: 'more', label: 'data.title', icon: 'download', to: '/data', order: 5 },
  { id: 'core.plugins', hub: 'more', label: 'nav.plugins', icon: 'plugin', to: '/plugins', order: 10 },
  { id: 'core.settings', hub: 'more', label: 'nav.settings', icon: 'settings', to: '/settings', order: 20 },
];

/** The sidebar entries of a hub, core and plugins, in order. */
export const hubItems = (hub: Hub): NavItem[] => byOrder([...CORE_NAV, ...navItems].filter((i) => i.hub === hub));
export const projectViews = shallowReactive<ProjectView[]>([]);
export const taskSections = shallowReactive<TaskSection[]>([]);
export const customizeSections = shallowReactive<CustomizeSection[]>([]);
export const createItems = shallowReactive<CreateItem[]>([]);

export const registerNavItem = (item: NavItem): Disposable => contribute(navItems, item);
export const registerProjectView = (view: ProjectView): Disposable => contribute(projectViews, view);
export const registerTaskSection = (section: TaskSection): Disposable => contribute(taskSections, section);
export const registerCustomizeSection = (section: CustomizeSection): Disposable => contribute(customizeSections, section);
export const registerCreateItem = (item: CreateItem): Disposable => contribute(createItems, item);
