import type { Ref } from 'vue';
import type { CommandRegistry } from '@/commands/registry';

/** Opens and closes the help ("?"): the page's tour and the keyboard shortcuts. */
export function registerHelpCommands(commands: CommandRegistry, helpOpen: Ref<boolean>): void {
  commands.register({
    id: 'app.help',
    title: 'commands.help',
    category: 'app',
    keybinding: 'Shift+?',
    run: () => {
      helpOpen.value = !helpOpen.value;
    },
  });
}
