<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Chart, PluginContext, Ref, Workspace } from '@/plugin-api';
import { OvButton, OvEmpty, OvIcon } from '@/shared/ui';
import { scopeOf } from './aggregate';
import ChartBuilder from './ChartBuilder.vue';
import ChartPanel from './ChartPanel.vue';

/**
 * The charts of one dashboard: given by id, or the dashboard of a project / portfolio (created with the default
 * charts the first time it is opened).
 */
const { ctx, dashboardId, target } = defineProps<{ ctx: PluginContext; dashboardId?: string; target?: Ref }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const dashboard = computed(() =>
  dashboardId
    ? ws.value.dashboards[dashboardId]
    : Object.values(ws.value.dashboards).find((d) => d.target?.type === target?.type && d.target?.id === target?.id),
);
const scope = computed(() => scopeOf(ws.value, dashboard.value?.target));
const builderOpen = shallowRef(false);
const editing = shallowRef<Chart>();

let creating = false;
watch(
  [dashboard, () => target?.id],
  async ([d]) => {
    if (!d && target && !dashboardId && !creating) {
      creating = true;
      await ctx.commands.execute('dashboard.ensure', { targetType: target.type, targetId: target.id, name: t('views.dashboard') });
      creating = false;
    }
  },
  { immediate: true },
);

const print = () => window.print();
function edit(chart?: Chart) {
  editing.value = chart;
  builderOpen.value = true;
}
</script>

<template>
  <section v-if="dashboard" class="flex flex-col gap-4 p-6" data-testid="dashboard">
    <div class="flex justify-end gap-2 print:hidden">
      <OvButton size="sm" variant="ghost" @click="print"><OvIcon name="print" />{{ t('reporting.print') }}</OvButton>
      <OvButton size="sm" variant="primary" data-testid="chart-add" @click="edit()"
        ><OvIcon name="add" />{{ t('reporting.addChart') }}</OvButton
      >
    </div>
    <OvEmpty v-if="!dashboard.charts.length" icon="chart" :title="t('reporting.noCharts')" :text="t('reporting.noChartsText')" />
    <div class="grid gap-4 lg:grid-cols-2">
      <ChartPanel
        v-for="(c, i) in dashboard.charts"
        :key="c.id"
        :ctx="ctx"
        :dashboard-id="dashboard.id"
        :chart="c"
        :scope="scope"
        :first="i === 0"
        :last="i === dashboard.charts.length - 1"
        :class="c.size === 'full' ? 'lg:col-span-2' : ''"
        @edit="edit(c)"
      />
    </div>
    <ChartBuilder v-model:open="builderOpen" :ctx="ctx" :dashboard-id="dashboard.id" :chart="editing" :scoped="!!dashboard.target" />
  </section>
</template>
