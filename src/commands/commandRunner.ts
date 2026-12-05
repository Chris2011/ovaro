import { errorText } from '@/shared/i18n/i18n';
import { toast } from '@/toast/toasts';
import type { CommandRegistry } from './registry';

/** Runs a command for the UI: the result as usual, plus an error toast when it fails. */
export function createCommandRunner(commands: CommandRegistry) {
  return async <R = unknown>(id: string, params?: unknown) => {
    const result = await commands.execute<R>(id, params);
    if (!result.ok) {
      toast({ kind: 'error', text: errorText(result.error) });
    }
    return result;
  };
}
