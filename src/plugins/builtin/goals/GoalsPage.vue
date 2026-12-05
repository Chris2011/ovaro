<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Goal, PluginContext, Workspace } from '@/plugin-api';
import { OvButton, OvEmpty, OvIcon, OvPageHeader, OvSegmentedControl, OvSelect, OvTabs } from '@/shared/ui';
import GoalRow from './GoalRow.vue';
import StrategyMap from './StrategyMap.vue';

/** All goals: company, team and my goals as a list (sub-goals indented) or as a strategy map. */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const tab = shallowRef<'company' | 'team' | 'mine'>('company');
const view = shallowRef<'list' | 'map'>('list');
const period = shallowRef('all');

const periods = computed(() => [...new Set(Object.values(ws.value.goals).map((g) => g.timePeriod))].sort());
const goals = computed(() =>
  Object.values(ws.value.goals).filter((g) => {
    const inTab =
      tab.value === 'company'
        ? !g.teamId
        : tab.value === 'team'
          ? !!g.teamId
          : g.ownerId === ws.value.meId || g.memberIds.includes(ws.value.meId);
    return inTab && (period.value === 'all' || g.timePeriod === period.value);
  }),
);
/** Depth-first rows; a goal whose parent is not shown starts a tree of its own. */
const rows = computed(() => {
  const shown = new Set(goals.value.map((g) => g.id));
  const out: { goal: Goal; depth: number }[] = [];
  const walk = (goal: Goal, depth: number) => {
    out.push({ goal, depth });
    goals.value.filter((g) => g.parentId === goal.id).forEach((g) => walk(g, depth + 1));
  };
  goals.value.filter((g) => !g.parentId || !shown.has(g.parentId)).forEach((g) => walk(g, 0));
  return out;
});
</script>

<template>
  <section class="mx-auto max-w-6xl px-6 py-8">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <OvPageHeader :title="t('goals.name')" :subtitle="t('goals.subtitle')" />
      <OvButton variant="primary" size="sm" data-testid="goals-create" @click="ctx.commands.execute('goals.new')"
        ><OvIcon name="add" />{{ t('goals.create') }}</OvButton
      >
    </div>
    <OvTabs
      v-model="tab"
      :label="t('goals.name')"
      :items="[
        { value: 'company', label: t('goals.tabs.company') },
        { value: 'team', label: t('goals.tabs.team') },
        { value: 'mine', label: t('goals.tabs.mine') },
      ]"
    />
    <div class="my-4 flex flex-wrap items-center gap-3">
      <OvSelect
        v-model="period"
        size="sm"
        :label="t('goals.period')"
        :options="[{ value: 'all', label: t('goals.allPeriods') }, ...periods.map((p) => ({ value: p, label: p }))]"
      />
      <OvSegmentedControl
        v-model="view"
        :label="t('goals.view')"
        :options="[
          { value: 'list', label: t('goals.list') },
          { value: 'map', label: t('goals.map') },
        ]"
      />
    </div>
    <OvEmpty v-if="!rows.length" icon="target" :title="t('goals.empty')" :text="t('goals.emptyText')" />
    <ul v-else-if="view === 'list'" class="divide-y divide-base-300 rounded-box border border-base-300" data-testid="goals-list">
      <GoalRow v-for="r in rows" :key="r.goal.id" :ctx="ctx" :goal="r.goal" :depth="r.depth" />
    </ul>
    <StrategyMap v-else :ctx="ctx" :goals="goals" />
  </section>
</template>
