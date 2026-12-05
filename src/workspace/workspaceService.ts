import type { DeepReadonly } from 'vue';
import type { History } from '@/commands/history';
import type { Patch } from '@/commands/patches';
import type { Disposable } from '@/shared/events';
import { provideService } from '@/plugin-host/serviceRegistry';
import { AppError } from '@/shared/errors';
import type { Workspace } from './types';
import type { WorkspaceStore } from './workspaceStore';

/**
 * Write access to the workspace for plugin commands (`ctx.services.get('workspace')`): goals, portfolios, rules …
 * bring their own commands and change their part of the document inside them. `mutate` refuses to run outside an
 * undoable command, so every change stays undoable and goes through the command registry (MASTERPLAN 5.3).
 */
export interface WorkspaceService {
  get(): DeepReadonly<Workspace>;
  mutate<R>(change: (ws: Workspace) => R): R;
  /** Every change made on this device, as patches (for a sync). Remote changes are not reported. */
  onPatches(listener: (patches: Patch[]) => void): Disposable;
  /** Writes changes from another device in – no undo step, waits while a command runs. */
  applyRemote(patches: Patch[]): void;
  /** Opens a whole workspace document from elsewhere (a sync server) as a new local workspace; returns its id. */
  adopt(ws: Workspace): Promise<string>;
}

declare module '@/plugin-api' {
  interface ServiceMap {
    workspace: WorkspaceService;
  }
}

export function provideWorkspaceService(
  store: WorkspaceStore,
  history: History<Workspace>,
  importWorkspace: (ws: Workspace) => Promise<string>,
): void {
  provideService('workspace', {
    get: () => store.ws as DeepReadonly<Workspace>,
    mutate: (change) => {
      if (!history.inTransaction) {
        throw new AppError('workspace.outsideCommand', 'Change the workspace only inside an undoable command');
      }
      return change(store.ws);
    },
    onPatches: (listener) => history.committed.on(listener),
    applyRemote: (patches) => history.applyRemote(patches),
    adopt: importWorkspace,
  });
}
