import type { App, Ref } from 'vue';
import type { Backend } from '@/backend/backend';
import type { Router } from 'vue-router';
import type { History } from '@/commands/history';
import type { CommandRegistry } from '@/commands/registry';
import type { PluginContext } from '@/plugin-host/context';
import type { PluginHost } from '@/plugin-host/host';
import type { Result } from '@/shared/errors';
import type { TourRunner } from '@/tours/tours';
import type { WorkspaceSession } from '@/workspace/startWorkspace';
import type { Workspace } from '@/workspace/types';

/**
 * The running app's services. Kept apart from `startApp` so features can use them without importing
 * the bootstrap (which imports the features).
 */
export interface Services {
  app: App;
  router: Router;
  commands: CommandRegistry;
  history: History<Workspace>;
  session: WorkspaceSession;
  plugins: PluginHost<PluginContext>;
  /** Where the data lives (ADR-010). */
  backend: Backend;
  /** Command bar visibility, and the text it opens with (e.g. ">" for commands only). */
  paletteOpen: Ref<boolean>;
  paletteQuery: Ref<string>;
  /** Help dialog visibility. */
  helpOpen: Ref<boolean>;
  /** The running coach-mark tour. */
  tours: TourRunner;
  /** Runs a command from the UI and shows a toast when it fails. */
  run<R = unknown>(id: string, params?: unknown): Promise<Result<R>>;
}

let services: Services | undefined;

export function setServices(value: Services): void {
  services = value;
}

export function useServices(): Services {
  if (!services) {
    throw new Error('Ovaro services are not started yet');
  }
  return services;
}
