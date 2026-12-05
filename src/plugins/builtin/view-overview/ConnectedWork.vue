<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Color, PluginContext, Project, StatusColor, Workspace } from '@/plugin-api';
import { OvChip, OvColorDot, OvIcon } from '@/shared/ui';

/** Goals this project supports and portfolios that contain it. */
const { ctx, project } = defineProps<{ ctx: PluginContext; project: Project }>();
const { t } = useI18n();
const STATUS_COLORS: Record<StatusColor, Color> = {
  on_track: 'green',
  at_risk: 'yellow',
  off_track: 'red',
  on_hold: 'blue',
  complete: 'blue-green',
  achieved: 'green',
  partial: 'yellow-orange',
  missed: 'red',
  dropped: 'cool-gray',
};
const ws = computed(() => ctx.workspace.get() as Workspace);
const goals = computed(() => Object.values(ws.value.goals).filter((g) => g.supportingProjectIds.includes(project.id)));
const portfolios = computed(() => Object.values(ws.value.portfolios).filter((p) => p.items.includes(`project:${project.id}`)));
</script>

<template>
  <section :aria-label="t('view-overview.goals')">
    <h2 class="mb-2 text-lg font-semibold">{{ t('view-overview.goals') }}</h2>
    <p v-if="!goals.length" class="text-sm opacity-60">{{ t('view-overview.noGoals') }}</p>
    <ul class="flex flex-col gap-1.5">
      <li v-for="g in goals" :key="g.id" class="flex items-center gap-2 text-sm">
        <OvIcon name="target" class="shrink-0 opacity-60" />
        <span class="min-w-0 flex-1 truncate">{{ g.name }}</span>
        <OvChip v-if="g.status" :color="STATUS_COLORS[g.status]">{{ t(`status.${g.status}`) }}</OvChip>
      </li>
    </ul>
  </section>
  <section v-if="portfolios.length" :aria-label="t('view-overview.portfolios')">
    <h2 class="mb-2 text-lg font-semibold">{{ t('view-overview.portfolios') }}</h2>
    <ul class="flex flex-col gap-1.5">
      <li v-for="p in portfolios" :key="p.id" class="flex items-center gap-2 text-sm"><OvColorDot :color="p.color" />{{ p.name }}</li>
    </ul>
  </section>
</template>
