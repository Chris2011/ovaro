<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Goal, PluginContext, Workspace } from '@/plugin-api';
import { OvAvatar, OvButton, OvIcon, OvProgress } from '@/shared/ui';
import { goalProgress } from './progress';
import StatusChip from './StatusChip.vue';

/** One goal in a list: name, time period, owner, progress and status. */
const { ctx, goal, depth = 0 } = defineProps<{ ctx: PluginContext; goal: Goal; depth?: number }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const owner = computed(() => ws.value.users[goal.ownerId]);
const percent = computed(() => goalProgress(ws.value, goal));
</script>

<template>
  <li class="flex items-center gap-3 px-4 py-2.5" :style="{ paddingLeft: `${1 + depth * 1.5}rem` }">
    <OvIcon :name="depth ? 'dependency' : 'target'" class="shrink-0 opacity-60" />
    <OvButton variant="bare" :to="`/goals/${goal.id}`" class="min-w-0 flex-1 truncate text-left font-medium hover:underline">{{
      goal.name
    }}</OvButton>
    <span class="hidden text-xs opacity-60 sm:inline">{{ goal.timePeriod }}</span>
    <OvAvatar :name="owner?.name" :color="owner?.color" :title="owner?.name" />
    <span class="flex w-36 items-center gap-2">
      <OvProgress :value="percent" :max="100" :label="t('goals.progress')" />
      <span class="w-9 text-right text-xs whitespace-nowrap tabular-nums">{{ percent }} %</span>
    </span>
    <span class="w-24 text-right"><StatusChip :status="goal.status" /></span>
  </li>
</template>
