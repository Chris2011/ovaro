<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { queries, type Goal, type PluginContext, type Workspace } from '@/plugin-api';
import { OvButton, OvColorDot, OvIcon, OvIconButton, OvSelect } from '@/shared/ui';

/** The projects and portfolios that support a goal: listed with their progress, added and removed here. */
const { ctx, goal } = defineProps<{ ctx: PluginContext; goal: Goal }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const link = (changes: Record<string, unknown>) => ctx.commands.execute('goal.link', { goalId: goal.id, ...changes });

const rows = computed(() => [
  ...goal.supportingProjectIds
    .map((id) => ws.value.projects[id])
    .filter((p) => !!p)
    .map((p) => ({
      key: `project:${p.id}`,
      name: p.name,
      color: p.color,
      to: `/projects/${p.id}`,
      icon: 'project',
      percent: queries.progress(queries.projectTasks(ws.value, p.id)).percent,
      remove: { projectId: p.id },
    })),
  ...goal.supportingPortfolioIds
    .map((id) => ws.value.portfolios[id])
    .filter((p) => !!p)
    .map((p) => ({
      key: `portfolio:${p.id}`,
      name: p.name,
      color: p.color,
      to: `/portfolios/${p.id}`,
      icon: 'portfolio',
      percent: undefined,
      remove: { portfolioId: p.id },
    })),
]);
const options = computed(() => [
  { value: '', label: t('goals.addSupporting') },
  ...Object.values(ws.value.projects)
    .filter((p) => p.kind === 'project' && !p.archived && !goal.supportingProjectIds.includes(p.id))
    .map((p) => ({ value: `project:${p.id}`, label: p.name })),
  ...Object.values(ws.value.portfolios)
    .filter((p) => !goal.supportingPortfolioIds.includes(p.id))
    .map((p) => ({ value: `portfolio:${p.id}`, label: `${t('goals.portfolio')}: ${p.name}` })),
]);
function add(value: string) {
  const [kind, id] = value.split(':');
  if (id) {
    void link(kind === 'project' ? { projectId: id } : { portfolioId: id });
  }
}
</script>

<template>
  <section class="flex flex-col gap-2" data-testid="goal-links">
    <header class="flex flex-wrap items-center justify-between gap-2">
      <h2 class="font-semibold">{{ t('goals.supporting') }}</h2>
      <OvSelect model-value="" size="sm" :label="t('goals.addSupporting')" :options="options" @update:model-value="add" />
    </header>
    <p v-if="!rows.length" class="text-sm opacity-60">{{ t('goals.noSupporting') }}</p>
    <ul v-else class="divide-y divide-base-300 rounded-box border border-base-300">
      <li v-for="r in rows" :key="r.key" class="flex items-center gap-3 px-4 py-2">
        <OvIcon :name="r.icon" class="opacity-60" />
        <OvColorDot :color="r.color" />
        <OvButton variant="bare" :to="r.to" class="min-w-0 flex-1 truncate text-left hover:underline">{{ r.name }}</OvButton>
        <span v-if="r.percent !== undefined" class="text-xs tabular-nums opacity-70">{{ t('goals.percentDone', { n: r.percent }) }}</span>
        <OvIconButton size="xs" :label="t('goals.removeSupporting', { name: r.name })" @click="link({ ...r.remove, remove: true })"
          ><OvIcon name="close"
        /></OvIconButton>
      </li>
    </ul>
  </section>
</template>
