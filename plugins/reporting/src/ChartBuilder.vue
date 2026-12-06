<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Chart, PluginContext, Workspace } from '@/plugin-api';
import { OvButton, OvDialog, OvInput, OvSegmentedControl, OvSelect } from '@/shared/ui';

/** Dialog that adds a chart or changes one: title, kind, source, grouping, measure, filters and width. */
const open = defineModel<boolean>('open', { required: true });
const { ctx, dashboardId, chart, scoped } = defineProps<{ ctx: PluginContext; dashboardId: string; chart?: Chart; scoped: boolean }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);

type Draft = Omit<Chart, 'id' | 'filter' | 'size'> & {
  size: 'half' | 'full';
  completion: 'all' | 'incomplete' | 'completed';
  projectIds: string[];
};
const blank = (): Draft => ({
  title: '',
  kind: 'column',
  source: 'tasks',
  groupBy: 'section',
  measure: 'count',
  size: 'half',
  completion: 'incomplete',
  projectIds: [],
});
const draft = ref<Draft>(blank());
watch(open, (isOpen) => {
  if (isOpen) {
    draft.value = chart
      ? {
          ...chart,
          size: chart.size ?? 'half',
          completion: chart.filter?.completion ?? 'all',
          projectIds: [...(chart.filter?.projectIds ?? [])],
        }
      : blank();
  }
});

const KINDS = ['column', 'bar', 'line', 'lollipop', 'donut', 'number', 'burnup', 'burndown'] as const;
const GROUPS: Record<Chart['source'], string[]> = {
  tasks: ['section', 'assignee', 'project', 'completed', 'due', 'week', 'none'],
  projects: ['status', 'owner', 'team', 'none'],
  goals: ['status', 'owner', 'team', 'period', 'none'],
  time: ['assignee', 'project', 'task', 'week', 'none'],
};
const fields = computed(() => Object.values(ws.value.customFields));
const groupOptions = computed(() => [
  ...GROUPS[draft.value.source].map((g) => ({ value: g, label: t(`reporting.groups.${g}`) })),
  ...(draft.value.source === 'tasks'
    ? fields.value.filter((f) => f.type === 'enum').map((f) => ({ value: `field:${f.id}`, label: f.name }))
    : []),
]);
const measureOptions = computed(() => {
  const numbers = fields.value.filter((f) => ['number', 'currency', 'percent'].includes(f.type));
  switch (draft.value.source) {
    case 'tasks':
      return [
        { value: 'count', label: t('reporting.measures.count') },
        { value: 'minutes', label: t('reporting.measures.estimate') },
        ...numbers.flatMap((f) => [
          { value: `sum:${f.id}`, label: t('reporting.measures.sum', { name: f.name }) },
          { value: `avg:${f.id}`, label: t('reporting.measures.avg', { name: f.name }) },
        ]),
      ];
    case 'projects':
      return [
        { value: 'count', label: t('reporting.measures.count') },
        { value: 'progress', label: t('reporting.measures.progress') },
      ];
    case 'time':
      return [
        { value: 'minutes', label: t('reporting.measures.time') },
        { value: 'count', label: t('reporting.measures.entries') },
      ];
    default:
      return [{ value: 'count', label: t('reporting.measures.count') }];
  }
});
// A source change resets grouping and measure to ones that source offers.
watch(
  () => draft.value.source,
  () => {
    if (!groupOptions.value.some((o) => o.value === draft.value.groupBy)) {
      draft.value.groupBy = groupOptions.value[0]!.value;
    }
    if (!measureOptions.value.some((o) => o.value === draft.value.measure)) {
      draft.value.measure = measureOptions.value[0]!.value;
    }
  },
);
const projects = computed(() => Object.values(ws.value.projects).filter((p) => p.kind === 'project' && !p.archived));
function toggleProject(id: string, on: boolean) {
  draft.value.projectIds = on ? [...draft.value.projectIds, id] : draft.value.projectIds.filter((x) => x !== id);
}

async function save() {
  const { completion, projectIds, ...rest } = draft.value;
  const payload = {
    ...rest,
    title: rest.title.trim() || t('reporting.untitledChart'),
    filter: { completion, ...(projectIds.length ? { projectIds } : {}) },
  };
  const r = chart
    ? await ctx.commands.execute('chart.update', { dashboardId, chartId: chart.id, chart: payload })
    : await ctx.commands.execute('chart.add', { dashboardId, chart: payload });
  if (r.ok) {
    open.value = false;
  }
}
</script>

<template>
  <OvDialog v-model:open="open" :label="chart ? t('reporting.editChart') : t('reporting.addChart')" :close-label="t('common.close')">
    <form class="flex flex-col gap-3 p-5" data-testid="chart-builder" @submit.prevent="save">
      <h2 class="text-lg font-semibold">{{ chart ? t('reporting.editChart') : t('reporting.addChart') }}</h2>
      <label class="flex flex-col gap-1 text-sm">
        {{ t('reporting.chartTitle') }}
        <OvInput v-model="draft.title" size="sm" :placeholder="t('reporting.untitledChart')" />
      </label>
      <div class="grid gap-3 sm:grid-cols-2">
        <OvSelect
          v-model="draft.kind"
          size="sm"
          :label="t('reporting.kind')"
          :options="KINDS.map((k) => ({ value: k, label: t(`reporting.kinds.${k}`) }))"
        />
        <OvSelect
          v-model="draft.source"
          size="sm"
          :label="t('reporting.source')"
          :options="(['tasks', 'projects', 'goals', 'time'] as const).map((s) => ({ value: s, label: t(`reporting.sources.${s}`) }))"
        />
        <OvSelect v-model="draft.groupBy" size="sm" :label="t('reporting.groupBy')" :options="groupOptions" />
        <OvSelect v-model="draft.measure" size="sm" :label="t('reporting.measure')" :options="measureOptions" />
        <OvSelect
          v-if="draft.source === 'tasks'"
          v-model="draft.completion"
          size="sm"
          :label="t('reporting.completion')"
          :options="(['incomplete', 'completed', 'all'] as const).map((c) => ({ value: c, label: t(`reporting.completions.${c}`) }))"
        />
        <OvSegmentedControl
          v-model="draft.size"
          :label="t('reporting.size')"
          :options="[
            { value: 'half', label: t('reporting.halfWidth') },
            { value: 'full', label: t('reporting.fullWidth') },
          ]"
        />
      </div>
      <fieldset v-if="!scoped && draft.source !== 'goals'" class="flex flex-col gap-1 text-sm">
        <legend class="mb-1 opacity-70">{{ t('reporting.projectsFilter') }}</legend>
        <div class="flex max-h-40 flex-col gap-1 overflow-y-auto">
          <label v-for="p in projects" :key="p.id" class="flex items-center gap-2">
            <OvInput type="checkbox" :model-value="draft.projectIds.includes(p.id)" @update:model-value="(v) => toggleProject(p.id, !!v)" />
            {{ p.name }}
          </label>
        </div>
      </fieldset>
      <div class="flex justify-end gap-2">
        <OvButton size="sm" variant="ghost" @click="open = false">{{ t('common.cancel') }}</OvButton>
        <OvButton size="sm" variant="primary" type="submit" data-testid="chart-save">{{ t('common.save') }}</OvButton>
      </div>
    </form>
  </OvDialog>
</template>
