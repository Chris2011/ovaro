import { shallowReactive } from 'vue';
import { contribute } from '@/shared/contributions';
import type { Disposable } from '@/shared/events';
import type { Project } from '@/workspace/types';

/**
 * How the sync of a project stands. `on`: changes go both ways by themselves, and the last try got through. `off`: the
 * sync of this project is switched off. `failed`: it is on, but the last try did not get through. `disconnected`: no
 * account. `unknown`: not known yet, or no plugin here that could say.
 */
export interface ProjectSync {
  state: 'on' | 'off' | 'failed' | 'disconnected' | 'unknown';
  syncedAt?: string;
  /** Why it failed, for the user. */
  error?: string;
}

/** A sync plugin that keeps projects in step with another app; says whether a project is connected right now. */
export interface ProjectSource {
  id: string;
  /** The `source.app` of the projects it looks after. */
  apps: readonly string[];
  /** Its page: the state of the sync, and where to connect. */
  to: string;
  /** Reactive (read inside `computed`). */
  connected: (project: Project) => boolean;
  /** The full answer (reactive too); a plugin from before Ovaro 0.9.1 only has `connected`. */
  sync?: (project: Project) => ProjectSync;
  /** Switches the sync of a project on, for the button next to "off". */
  turnOn?: (project: Project) => unknown;
  /** It deletes a project in the other app too when the user asks for it (`project.deleted` with `original`). */
  deletesOriginal?: boolean;
  pluginId?: string;
}

export const projectSources = shallowReactive<ProjectSource[]>([]);

export const registerProjectSource = (source: ProjectSource): Disposable => contribute(projectSources, source);

/** The sync of a project that came from another app; undefined for one made here. Everything that says "synced" asks this. */
export function projectSync(project: Project): (ProjectSync & { source?: ProjectSource }) | undefined {
  if (!project.source) {
    return undefined;
  }
  const { app, paused } = project.source;
  const source = projectSources.find((s) => s.apps.includes(app));
  const sync = source?.sync?.(project) ?? {
    state: paused ? 'off' : !source ? 'unknown' : source.connected(project) ? 'on' : 'disconnected',
  };
  return { ...sync, source };
}

/** Another app keeps the project in step (also while that hangs for a moment) – not merely "came from there once". */
export const isSynced = (project: Project): boolean => ['on', 'failed', 'unknown'].includes(projectSync(project)?.state ?? '');
