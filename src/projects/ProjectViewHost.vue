<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useServices } from '@/app/services';
import { useI18n } from 'vue-i18n';
import { byOrder } from '@/shared/contributions';
import { useSettings } from '@/settings/settingsStore';
import { tr } from '@/shared/i18n/i18n';
import { OvButton, OvEmpty, OvIcon, OvIconButton, OvPopover, OvTabs } from '@/shared/ui';
import { projectViews } from '@/shell/slots';
import type { Project } from '@/workspace/types';

/**
 * The tabs of a project (or My tasks) and the open tab's view. Tabs are the project's `views` that a plugin offers;
 * `base` is the URL the tab names are appended to, or `link` makes a tab's address (the split view keeps its query).
 * Without a tab in the address it opens the view set in Settings.
 */
const { project, view, base, link } = defineProps<{ project: Project; view?: string; base: string; link?: (kind: string) => string }>();
const { t } = useI18n();
const { run } = useServices();
const settings = useSettings();

const fits = (v: (typeof projectViews)[number]) => (project.kind === 'my-tasks' ? !!v.myTasks : true) && (v.when?.(project) ?? true);
const available = computed(() => {
  const offered = byOrder(projectViews).filter(fits);
  const order = project.views;
  return offered.filter((v) => order.includes(v.kind)).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
});
/** The tab the address names, else the view projects open in (Settings), else the first tab. */
const current = computed(
  () =>
    available.value.find((v) => v.kind === view) ??
    available.value.find((v) => !view && v.kind === settings.defaultView) ??
    available.value[0],
);
const tabs = computed(() =>
  available.value.map((v) => ({ value: v.kind, label: tr(v.label), icon: v.icon, to: link ? link(v.kind) : `${base}/${v.kind}` })),
);
/** Views plugins offer that this project has not shown yet: the "+" adds them as tabs. */
const hidden = computed(() => byOrder(projectViews).filter((v) => fits(v) && !project.views.includes(v.kind)));
const adding = shallowRef(false);
async function addTab(kind: string) {
  adding.value = false;
  await run('project.setViews', { id: project.id, views: [...project.views, kind] });
}
async function removeTab(kind: string) {
  await run('project.setViews', { id: project.id, views: project.views.filter((v) => v !== kind) });
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <OvTabs :model-value="current?.kind" :items="tabs" :label="t('project.views')" class="px-6 ov-no-print">
      <OvPopover v-model:open="adding" :width="240" :label="t('project.addTab')">
        <template #trigger="{ toggle }">
          <OvIconButton size="xs" class="mb-1" :label="t('project.addTab')" data-testid="add-tab" @click="toggle"
            ><OvIcon name="add"
          /></OvIconButton>
        </template>
        <OvButton
          v-for="v in hidden"
          :key="v.kind"
          variant="bare"
          class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-base-200"
          @click="addTab(v.kind)"
        >
          <OvIcon :name="v.icon" />{{ tr(v.label) }}
        </OvButton>
        <p v-if="!hidden.length" class="px-2 py-1.5 text-xs opacity-60">{{ t('project.allTabsShown') }}</p>
        <OvButton
          v-if="current && available.length > 1"
          variant="bare"
          class="mt-1 flex w-full items-center gap-2 rounded-md border-t border-base-300 px-2 py-1.5 text-left text-error hover:bg-base-200"
          @click="(removeTab(current.kind), (adding = false))"
        >
          <OvIcon name="eye-off" />{{ t('project.hideTab', { tab: tr(current.label) }) }}
        </OvButton>
      </OvPopover>
      <slot name="tabs-end" />
    </OvTabs>
    <div class="min-h-0 flex-1 overflow-auto print:overflow-visible">
      <component
        :is="current.component"
        v-if="current"
        class="motion-safe:animate-[ov-fade-in_200ms_ease-out]"
        :key="`${project.id}-${current.kind}`"
        v-bind="current.props"
        :project="project"
      />
      <OvEmpty v-else icon="plugin" :title="t('project.noViews')" :text="t('project.noViewsText')" />
    </div>
  </div>
</template>
