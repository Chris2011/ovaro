import type { PluginContext } from '@/plugin-api';

/** Runs a command from the UI; a failure shows as an error toast and resolves to undefined. */
export async function run<R = unknown>(ctx: PluginContext, id: string, params?: unknown): Promise<R | undefined> {
  const result = await ctx.commands.execute<R>(id, params);
  if (!result.ok) {
    ctx.ui.toast({ kind: 'error', text: result.error.message });
    return undefined;
  }
  return result.value;
}
