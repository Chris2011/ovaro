import { tryOnScopeDispose } from '@vueuse/core';
import { computed, shallowReadonly, shallowRef } from 'vue';
import { useServices } from '@/app/services';
import type { PluginInfo } from './host';
import { PACKAGES, type PackageId } from './packages';

export interface PluginGroup {
  /** `shared` = plugins without a package, for everyone. */
  id: PackageId | 'shared';
  plugins: PluginInfo[];
}

/** Live list of plugins, grouped by package; switching goes through the `plugins.*` commands. */
export function usePluginList() {
  const { plugins, run } = useServices();
  const list = shallowRef(plugins.list());
  const sub = plugins.changed.on(() => (list.value = plugins.list()));
  tryOnScopeDispose(() => sub.dispose());

  // Shared first, then the packages in their fixed order; empty packages are left out.
  const groups = computed<PluginGroup[]>(() =>
    (['shared', ...PACKAGES] as const)
      .map((id) => ({ id, plugins: list.value.filter((p) => (p.manifest.package ?? 'shared') === id) }))
      .filter((g) => g.plugins.length),
  );

  const setEnabled = (id: string, enabled: boolean) => run('plugins.setEnabled', { id, enabled });
  const setPackageEnabled = (pkg: PackageId, enabled: boolean) => run('plugins.setPackageEnabled', { package: pkg, enabled });

  return { plugins: shallowReadonly(list), groups, setEnabled, setPackageEnabled };
}
