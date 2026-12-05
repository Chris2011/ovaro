<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { Chart, Id, PluginContext } from '@/plugin-api';
import { OvIcon, OvIconButton } from '@/shared/ui';
import ChartView from './ChartView.vue';

/** One chart on a dashboard with its tools: edit, move up / down, half / full width, delete. */
const { ctx, dashboardId, chart } = defineProps<{
  ctx: PluginContext;
  dashboardId: string;
  chart: Chart;
  scope?: Id[];
  first: boolean;
  last: boolean;
}>();
const emit = defineEmits<{ edit: [] }>();
const { t } = useI18n();
const run = (id: string, params: Record<string, unknown> = {}) => ctx.commands.execute(id, { dashboardId, chartId: chart.id, ...params });
</script>

<template>
  <section
    class="flex min-w-0 flex-col gap-2 rounded-box border border-base-300 bg-base-100 p-4 break-inside-avoid"
    :aria-label="chart.title"
    data-testid="chart-panel"
  >
    <header class="flex items-center gap-1">
      <h3 class="min-w-0 flex-1 truncate font-semibold">{{ chart.title || t('reporting.untitledChart') }}</h3>
      <span class="flex items-center print:hidden">
        <OvIconButton size="xs" :label="t('reporting.editChart')" @click="emit('edit')"><OvIcon name="edit" /></OvIconButton>
        <OvIconButton v-if="!first" size="xs" :label="t('reporting.moveUp')" @click="run('chart.move', { delta: -1 })"
          ><OvIcon name="arrow-up"
        /></OvIconButton>
        <OvIconButton v-if="!last" size="xs" :label="t('reporting.moveDown')" @click="run('chart.move', { delta: 1 })"
          ><OvIcon name="arrow-down"
        /></OvIconButton>
        <OvIconButton
          size="xs"
          :label="chart.size === 'full' ? t('reporting.halfWidth') : t('reporting.fullWidth')"
          @click="run('chart.update', { chart: { size: chart.size === 'full' ? 'half' : 'full' } })"
        >
          <OvIcon :name="chart.size === 'full' ? 'minimize' : 'maximize'" />
        </OvIconButton>
        <OvIconButton size="xs" :label="t('reporting.deleteChart')" @click="run('chart.delete')"><OvIcon name="delete" /></OvIconButton>
      </span>
    </header>
    <ChartView :ctx="ctx" :chart="chart" :scope="scope" />
  </section>
</template>
