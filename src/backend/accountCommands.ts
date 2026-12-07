import type { CommandRegistry } from '@/commands/registry';
import type { WorkspaceSession } from '@/workspace/startWorkspace';
import type { Backend } from './backend';
import { registerLocalDataCommands } from './localData';

/** The account: sign out (after what is still waiting reached the server) and the data of the old browser database. */
export function registerAccountCommands(commands: CommandRegistry, backend: Backend, session: WorkspaceSession): void {
  commands.register({
    id: 'account.signOut',
    title: 'sync.signOut',
    category: 'app',
    remote: false,
    description: 'Signs out of Ovaro on this device.',
    run: async () => {
      await session.save();
      await backend.signOut();
      location.assign('/');
    },
  });
  registerLocalDataCommands(commands, backend, () => session.refreshList());
}
