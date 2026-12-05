import { shallowReactive } from 'vue';
import { contribute } from '@/shared/contributions';
import type { Disposable } from '@/shared/events';

/** An entry of a project's "…" menu from a plugin (export, import, print, save as template …). */
export interface ProjectMenuItem {
  id: string;
  /** i18n key */
  label: string;
  icon: string;
  /** Run with `{ id, projectId }` of the project. */
  command: string;
  pluginId?: string;
}

export const projectMenuItems = shallowReactive<ProjectMenuItem[]>([]);

export const registerProjectMenuItem = (item: ProjectMenuItem): Disposable => contribute(projectMenuItems, item);
