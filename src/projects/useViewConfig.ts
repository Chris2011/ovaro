import { computed } from 'vue';
import type { PluginContext } from '@/plugin-host/context';
import type { Project, ViewConfig } from '@/workspace/types';

/** A view's saved settings (group, sort, filter, hidden fields) and a setter that stores them through the command. */
export function useViewConfig(ctx: PluginContext, project: () => Project, kind: string, defaults: ViewConfig) {
  const config = computed<ViewConfig>(() => ({ ...defaults, ...(project().viewConfigs[kind] as ViewConfig | undefined) }));
  const update = (patch: Partial<ViewConfig>) =>
    ctx.commands.execute('project.setViewConfig', { id: project().id, view: kind, config: { ...config.value, ...patch } });
  return { config, update };
}
