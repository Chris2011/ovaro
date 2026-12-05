<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Dashboard, PluginContext, Workspace } from '@/plugin-api';
import { OvButton, OvEmpty, OvIcon, OvPageHeader } from '@/shared/ui';

/** Reporting: the universal dashboards (across the workspace) and those of projects and portfolios. */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const all = computed(() => Object.values(ws.value.dashboards).sort((a, b) => a.name.localeCompare(b.name)));
const universal = computed(() => all.value.filter((d) => !d.target));
const targeted = computed(() =>
  all.value.filter((d) => d.target && (d.target.type === 'project' ? ws.value.projects : ws.value.portfolios)[d.target.id]),
);
const targetName = (d: Dashboard) =>
  (d.target?.type === 'project' ? ws.value.projects[d.target.id]?.name : ws.value.portfolios[d.target?.id ?? '']?.name) ?? '';

async function create() {
  const r = await ctx.commands.execute<string>('dashboard.create', { name: t('reporting.untitled') });
  if (r.ok) {
    await ctx.ui.navigate(`/reporting/${r.value}`);
  }
}
</script>

<template>
  <section class="mx-auto max-w-5xl px-6 py-8">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <OvPageHeader :title="t('reporting.name')" :subtitle="t('reporting.subtitle')" />
      <OvButton variant="primary" size="sm" data-testid="dashboard-create" @click="create"
        ><OvIcon name="add" />{{ t('reporting.create') }}</OvButton
      >
    </div>
    <h2 class="mb-2 font-semibold">{{ t('reporting.universal') }}</h2>
    <OvEmpty v-if="!universal.length" icon="dashboard" :title="t('reporting.empty')" :text="t('reporting.emptyText')" />
    <ul v-else class="mb-8 grid gap-3 sm:grid-cols-2">
      <li v-for="d in universal" :key="d.id">
        <OvButton
          variant="bare"
          :to="`/reporting/${d.id}`"
          class="flex items-center gap-3 rounded-box border border-base-300 p-4 hover:border-primary"
        >
          <OvIcon name="dashboard" class="text-primary" />
          <span class="min-w-0 flex-1"
            ><span class="block truncate font-medium">{{ d.name }}</span
            ><span class="text-xs opacity-60">{{ t('reporting.nCharts', { n: d.charts.length }) }}</span></span
          >
        </OvButton>
      </li>
    </ul>
    <template v-if="targeted.length">
      <h2 class="mb-2 font-semibold">{{ t('reporting.ofProjects') }}</h2>
      <ul class="grid gap-3 sm:grid-cols-2">
        <li v-for="d in targeted" :key="d.id">
          <OvButton
            variant="bare"
            :to="d.target!.type === 'project' ? `/projects/${d.target!.id}/dashboard` : `/portfolios/${d.target!.id}`"
            class="flex items-center gap-3 rounded-box border border-base-300 p-4 hover:border-primary"
          >
            <OvIcon :name="d.target!.type === 'project' ? 'project' : 'portfolio'" class="opacity-60" />
            <span class="min-w-0 flex-1 truncate">{{ targetName(d) }}</span>
          </OvButton>
        </li>
      </ul>
    </template>
  </section>
</template>
