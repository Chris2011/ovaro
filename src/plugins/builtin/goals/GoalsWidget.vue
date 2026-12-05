<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext, Workspace } from '@/plugin-api';
import { OvButton, OvProgress } from '@/shared/ui';
import { goalProgress } from './progress';
import StatusChip from './StatusChip.vue';

/** Home widget: the goals I own or follow, with progress and status. */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const goals = computed(() =>
  Object.values(ws.value.goals)
    .filter((g) => g.ownerId === ws.value.meId || g.memberIds.includes(ws.value.meId))
    .slice(0, 6),
);
</script>

<template>
  <section class="rounded-box border border-base-300 p-5" data-testid="home-goals">
    <header class="mb-3 flex items-center justify-between">
      <h2 class="font-semibold">{{ t('goals.myGoals') }}</h2>
      <OvButton variant="bare" to="/goals" class="text-sm opacity-60 hover:underline">{{ t('goals.viewAll') }}</OvButton>
    </header>
    <p v-if="!goals.length" class="text-sm opacity-60">{{ t('goals.noMyGoals') }}</p>
    <ul class="flex flex-col gap-3">
      <li v-for="g in goals" :key="g.id" class="flex flex-col gap-1">
        <span class="flex items-center gap-2">
          <OvButton variant="bare" :to="`/goals/${g.id}`" class="min-w-0 flex-1 truncate text-left text-sm font-medium hover:underline">{{
            g.name
          }}</OvButton>
          <StatusChip :status="g.status" />
        </span>
        <span class="flex items-center gap-2">
          <OvProgress :value="goalProgress(ws, g)" :max="100" :label="t('goals.progressOf', { name: g.name })" />
          <span class="w-10 text-right text-xs whitespace-nowrap tabular-nums">{{ goalProgress(ws, g) }} %</span>
        </span>
      </li>
    </ul>
  </section>
</template>
