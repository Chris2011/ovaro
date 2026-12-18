import { shallowReactive } from 'vue';
import { contribute } from '@/shared/contributions';
import type { Disposable } from '@/shared/events';
import type { Project } from '@/workspace/types';

/** A sync plugin that keeps projects in step with another app; says whether a project is connected right now. */
export interface ProjectSource {
  id: string;
  /** The `source.app` of the projects it looks after. */
  apps: readonly string[];
  /** Its page: the state of the sync, and where to connect. */
  to: string;
  /** Reactive (read inside `computed`). */
  connected: (project: Project) => boolean;
  /** It deletes a project in the other app too when the user asks for it (`project.deleted` with `original`). */
  deletesOriginal?: boolean;
  pluginId?: string;
}

export const projectSources = shallowReactive<ProjectSource[]>([]);

export const registerProjectSource = (source: ProjectSource): Disposable => contribute(projectSources, source);
