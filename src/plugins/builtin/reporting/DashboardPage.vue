<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import type { PluginContext, Workspace } from '@/plugin-api';
import { OvButton, OvEmpty, OvIcon, OvIconButton, OvInlineText } from '@/shared/ui';
import DashboardView from './DashboardView.vue';

/** A universal dashboard on its own page: rename, delete, and its charts. */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
const route = useRoute();
const ws = computed(() => ctx.workspace.get() as Workspace);
const dashboard = computed(() => ws.value.dashboards[String(route.params.id)]);

async function remove() {
  if (
    window.confirm(t('reporting.confirmDelete', { name: dashboard.value!.name })) &&
    (await ctx.commands.execute('dashboard.delete', { id: dashboard.value!.id })).ok
  ) {
    await ctx.ui.navigate('/reporting');
  }
}
</script>

<template>
  <OvEmpty v-if="!dashboard" icon="dashboard" :title="t('reporting.notFound')"
    ><OvButton to="/reporting">{{ t('reporting.back') }}</OvButton></OvEmpty
  >
  <article v-else class="mx-auto max-w-6xl py-6">
    <header class="flex items-center gap-2 px-6 print:hidden">
      <OvIconButton :label="t('reporting.back')" to="/reporting"><OvIcon name="back" /></OvIconButton>
      <OvInlineText
        class="flex-1"
        size="xl"
        :value="dashboard.name"
        :label="t('reporting.dashboardName')"
        @commit="(v) => ctx.commands.execute('dashboard.update', { id: dashboard!.id, name: v })"
      />
      <OvIconButton :label="t('reporting.deleteDashboard')" @click="remove"><OvIcon name="delete" /></OvIconButton>
    </header>
    <h1 class="hidden px-6 text-2xl font-semibold print:block">{{ dashboard.name }}</h1>
    <DashboardView :ctx="ctx" :dashboard-id="dashboard.id" />
  </article>
</template>
