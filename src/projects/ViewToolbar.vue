<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext } from '@/plugin-host/context';
import type { Project, ViewConfig } from '@/workspace/types';
import { OvButton, OvIcon, OvInput, OvPopover, OvSelect, OvToggle } from '@/shared/ui';

/**
 * Toolbar of List and Board: add task (with `addMenu`: also a section or a milestone), filter (completion, assignee, due), sort, group, hidden fields and search.
 * Emits `change` with the changed part of the view config; the default slot takes a view's own controls.
 */
const {
  ctx,
  project,
  config,
  columns = [],
  groupable = true,
  addMenu = false,
} = defineProps<{
  ctx: PluginContext;
  project: Project;
  config: ViewConfig;
  columns?: { id: string; label: string }[];
  groupable?: boolean;
  /** A menu next to "Add task" for a section or a milestone. */
  addMenu?: boolean;
}>();
const emit = defineEmits<{ change: [patch: Partial<ViewConfig>]; add: []; addSection: []; addMilestone: [] }>();
/** Search in task names: kept in the view only, not saved. */
const text = defineModel<string>('search', { default: '' });
const { t } = useI18n();
const filterOpen = shallowRef(false);
const fieldsOpen = shallowRef(false);
const addOpen = shallowRef(false);
const pick = (what: 'addSection' | 'addMilestone') => {
  addOpen.value = false;
  if (what === 'addSection') {
    emit('addSection');
  } else {
    emit('addMilestone');
  }
};

const ws = computed(() => ctx.workspace.get());
const fields = computed(() => project.customFieldIds.map((id) => ws.value.customFields[id]).filter((f) => !!f));
const sortOptions = computed(() => [
  ...(['manual', 'due', 'start', 'assignee', 'created', 'modified', 'likes', 'name'] as const).map((v) => ({
    value: v as string,
    label: t(`toolbar.sort.${v}`),
  })),
  ...fields.value.map((f) => ({ value: `field:${f.id}`, label: f.name })),
]);
const groupOptions = computed(() => [
  ...(['section', 'assignee', 'due', 'completed', 'none'] as const).map((v) => ({ value: v as string, label: t(`toolbar.group.${v}`) })),
  ...fields.value.filter((f) => f.type === 'enum').map((f) => ({ value: `field:${f.id}`, label: f.name })),
]);
const completion = computed({
  get: () => config.filter?.completion ?? 'incomplete',
  set: (v: string) => emit('change', { filter: { ...config.filter, completion: v as 'incomplete' | 'completed' | 'all' } }),
});
const due = computed({
  get: () => config.filter?.due ?? '',
  set: (v: string) => emit('change', { filter: { ...config.filter, due: (v || undefined) as never } }),
});
const mine = computed({
  get: () => !!config.filter?.assigneeIds?.includes(ws.value.meId),
  set: (v: boolean) => emit('change', { filter: { ...config.filter, assigneeIds: v ? [ws.value.meId] : undefined } }),
});
const sortBy = computed({
  get: () => (config.sortBy ?? 'manual') as string,
  set: (v: string) => emit('change', { sortBy: v as ViewConfig['sortBy'] }),
});
const groupBy = computed({
  get: () => (config.groupBy ?? 'section') as string,
  set: (v: string) => emit('change', { groupBy: v as ViewConfig['groupBy'] }),
});
const activeFilters = computed(
  () =>
    [config.filter?.due, config.filter?.assigneeIds?.length, config.filter?.completion && config.filter.completion !== 'incomplete'].filter(
      Boolean,
    ).length,
);

function toggleColumn(id: string, shown: boolean) {
  const hidden = new Set(config.hiddenFields ?? []);
  if (shown) {
    hidden.delete(id);
  } else {
    hidden.add(id);
  }
  emit('change', { hiddenFields: [...hidden] });
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-2 px-6 py-2">
    <span class="flex items-center gap-px">
      <OvButton size="sm" variant="primary" :class="addMenu && 'rounded-r-none'" data-testid="view-add-task" @click="emit('add')"
        ><OvIcon name="add" />{{ t('toolbar.addTask') }}</OvButton
      >
      <OvPopover v-if="addMenu" v-model:open="addOpen" :width="200" :label="t('toolbar.addMore')">
        <template #trigger="{ toggle }">
          <OvButton
            size="sm"
            variant="primary"
            square
            class="rounded-l-none"
            :aria-label="t('toolbar.addMore')"
            data-testid="view-add-more"
            @click="toggle"
            ><OvIcon name="down" :size="14" class="transition-transform duration-200" :class="addOpen && 'rotate-180'"
          /></OvButton>
        </template>
        <div role="menu" class="flex flex-col p-1">
          <OvButton
            variant="bare"
            role="menuitem"
            class="flex items-center gap-2 rounded-md px-3 py-1.5 text-left text-sm hover:bg-base-200"
            data-testid="view-add-section"
            @click="pick('addSection')"
            ><OvIcon name="divider" />{{ t('toolbar.addSection') }}</OvButton
          >
          <OvButton
            variant="bare"
            role="menuitem"
            class="flex items-center gap-2 rounded-md px-3 py-1.5 text-left text-sm hover:bg-base-200"
            data-testid="view-add-milestone"
            @click="pick('addMilestone')"
            ><OvIcon name="milestone" />{{ t('toolbar.addMilestone') }}</OvButton
          >
        </div>
      </OvPopover>
    </span>
    <OvPopover v-model:open="filterOpen" :width="260" :label="t('toolbar.filter')">
      <template #trigger="{ toggle }">
        <OvButton size="sm" variant="ghost" data-testid="view-filter" @click="toggle">
          <OvIcon name="filter" />{{ t('toolbar.filter')
          }}<span v-if="activeFilters" class="rounded-full bg-primary px-1.5 text-xs text-primary-content">{{ activeFilters }}</span>
        </OvButton>
      </template>
      <div class="flex flex-col gap-3 p-3 text-sm">
        <label class="flex items-center justify-between gap-2">
          {{ t('toolbar.completion') }}
          <OvSelect
            v-model="completion"
            size="sm"
            :label="t('toolbar.completion')"
            :options="['incomplete', 'completed', 'all'].map((v) => ({ value: v, label: t(`toolbar.completionOptions.${v}`) }))"
          />
        </label>
        <label class="flex items-center justify-between gap-2">
          {{ t('toolbar.due') }}
          <OvSelect
            v-model="due"
            size="sm"
            :label="t('toolbar.due')"
            :options="
              ['', 'overdue', 'today', 'this-week', 'next-week', 'no-date'].map((v) => ({
                value: v,
                label: t(`toolbar.dueOptions.${v || 'any'}`),
              }))
            "
          />
        </label>
        <OvToggle v-model="mine" :label="t('toolbar.justMine')" />
      </div>
    </OvPopover>
    <label class="flex items-center gap-1 text-sm">
      <OvIcon name="sort" class="opacity-60" />
      <OvSelect v-model="sortBy" size="sm" :options="sortOptions" :label="t('toolbar.sortBy')" data-testid="view-sort" />
    </label>
    <label v-if="groupable" class="flex items-center gap-1 text-sm">
      <OvIcon name="group" class="opacity-60" />
      <OvSelect v-model="groupBy" size="sm" :options="groupOptions" :label="t('toolbar.groupBy')" data-testid="view-group" />
    </label>
    <OvPopover v-if="columns.length" v-model:open="fieldsOpen" :width="240" :label="t('toolbar.fields')">
      <template #trigger="{ toggle }">
        <OvButton size="sm" variant="ghost" @click="toggle"><OvIcon name="columns" />{{ t('toolbar.fields') }}</OvButton>
      </template>
      <div class="flex flex-col gap-2 p-3">
        <OvToggle
          v-for="c in columns"
          :key="c.id"
          :model-value="!config.hiddenFields?.includes(c.id)"
          :label="c.label"
          @update:model-value="(v: boolean) => toggleColumn(c.id, v)"
        />
      </div>
    </OvPopover>
    <slot />
    <OvInput
      v-model="text"
      type="search"
      size="sm"
      class="ml-auto max-w-48"
      :placeholder="t('toolbar.search')"
      :aria-label="t('toolbar.search')"
    />
  </div>
</template>
