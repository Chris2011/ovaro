<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import type { PluginContext, Workspace } from '@/plugin-api';
import { OvButton, OvColorDot, OvEmpty, OvIcon, OvIconButton, OvInlineText, OvTabs } from '@/shared/ui';
import PortfolioList from './PortfolioList.vue';
import PortfolioStatus from './PortfolioStatus.vue';
import PortfolioTimeline from './PortfolioTimeline.vue';

/** One portfolio: List, Timeline, Workload, Dashboard and Progress tabs. */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
const route = useRoute();
const ws = computed(() => ctx.workspace.get() as Workspace);
const portfolio = computed(() => ws.value.portfolios[String(route.params.id)]);
const tab = shallowRef<'list' | 'timeline' | 'workload' | 'dashboard' | 'progress'>('list');
/** The dashboard comes from the reporting plugin, when it is switched on. */
const dashboardView = computed(() => {
  try {
    return ctx.services.get('reporting').dashboardView;
  } catch {
    return undefined;
  }
});

async function remove() {
  if (
    window.confirm(t('portfolios.confirmDelete', { name: portfolio.value!.name })) &&
    (await ctx.commands.execute('portfolio.delete', { id: portfolio.value!.id })).ok
  ) {
    await ctx.ui.navigate('/portfolios');
  }
}
</script>

<template>
  <OvEmpty v-if="!portfolio" icon="portfolio" :title="t('portfolios.notFound')"
    ><OvButton to="/portfolios">{{ t('portfolios.back') }}</OvButton></OvEmpty
  >
  <article v-else class="flex min-h-0 flex-col" data-testid="portfolio-page">
    <header class="flex items-center gap-2 px-6 pt-6 pb-2">
      <OvIconButton :label="t('portfolios.back')" to="/portfolios"><OvIcon name="back" /></OvIconButton>
      <OvColorDot :color="portfolio.color" size="lg" />
      <OvInlineText
        class="flex-1"
        size="xl"
        :value="portfolio.name"
        :label="t('portfolios.portfolioName')"
        @commit="(v) => ctx.commands.execute('portfolio.update', { id: portfolio!.id, name: v })"
      />
      <OvIconButton :label="t('portfolios.delete')" @click="remove"><OvIcon name="delete" /></OvIconButton>
    </header>
    <OvTabs
      v-model="tab"
      class="px-6"
      :label="t('portfolios.views')"
      :items="[
        { value: 'list', label: t('portfolios.tabs.list'), icon: 'list' },
        { value: 'timeline', label: t('portfolios.tabs.timeline'), icon: 'timeline' },
        { value: 'workload', label: t('portfolios.tabs.workload'), icon: 'users' },
        { value: 'dashboard', label: t('portfolios.tabs.dashboard'), icon: 'dashboard' },
        { value: 'progress', label: t('portfolios.tabs.progress'), icon: 'trend' },
      ]"
    />
    <PortfolioList v-if="tab === 'list'" :ctx="ctx" :portfolio="portfolio" />
    <PortfolioTimeline v-else-if="tab === 'timeline'" :ctx="ctx" :portfolio="portfolio" />
    <OvEmpty v-else-if="tab === 'workload'" icon="users" :title="t('portfolios.workloadTitle')" :text="t('portfolios.workloadText')">
      <OvButton variant="primary" :to="`/workload?portfolio=${portfolio.id}`">{{ t('portfolios.openWorkload') }}</OvButton>
    </OvEmpty>
    <template v-else-if="tab === 'dashboard'">
      <component :is="dashboardView" v-if="dashboardView" :ctx="ctx" :target="{ type: 'portfolio', id: portfolio.id }" />
      <OvEmpty v-else icon="dashboard" :title="t('portfolios.noReporting')" :text="t('portfolios.noReportingText')" />
    </template>
    <PortfolioStatus v-else :ctx="ctx" :portfolio="portfolio" />
  </article>
</template>
