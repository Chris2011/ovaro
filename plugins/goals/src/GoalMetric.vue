<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Goal, PluginContext, Workspace } from '@/plugin-api';
import { OvInlineText, OvProgress, OvSelect } from '@/shared/ui';
import { goalProgress, valueAt } from './progress';

/** The metric of a goal: kind, unit, initial / current / target, where progress comes from, and the progress bar. */
const { ctx, goal } = defineProps<{ ctx: PluginContext; goal: Goal }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const percent = computed(() => goalProgress(ws.value, goal));
const manual = computed(() => goal.metric.source === 'manual');
const current = computed(() => (manual.value ? goal.metric.current : Math.round(valueAt(goal, percent.value) * 100) / 100));
const setMetric = (changes: Record<string, unknown>) => ctx.commands.execute('goal.update', { id: goal.id, metric: changes });
const num = (v: string) => Number(v.replace(',', '.')) || 0;
const unit = computed(() => (goal.metric.kind === 'percent' ? '%' : (goal.metric.unit ?? '')));
</script>

<template>
  <section class="flex flex-col gap-3 rounded-box border border-base-300 p-4" :aria-label="t('goals.metric')">
    <header class="flex flex-wrap items-center gap-3">
      <h2 class="flex-1 font-semibold">{{ t('goals.metric') }}</h2>
      <OvSelect
        :model-value="goal.metric.kind"
        size="sm"
        :label="t('goals.metricKind')"
        :options="(['percent', 'number', 'currency', 'none'] as const).map((k) => ({ value: k, label: t(`goals.kinds.${k}`) }))"
        @update:model-value="(v) => setMetric({ kind: v })"
      />
      <OvSelect
        :model-value="goal.metric.source"
        size="sm"
        :label="t('goals.source')"
        :options="(['manual', 'subgoals', 'projects', 'tasks'] as const).map((k) => ({ value: k, label: t(`goals.sources.${k}`) }))"
        @update:model-value="(v) => setMetric({ source: v })"
      />
    </header>
    <div class="flex items-center gap-3">
      <OvProgress :value="percent" :max="100" :label="t('goals.progress')" />
      <strong class="w-14 text-right tabular-nums" data-testid="goal-percent">{{ percent }} %</strong>
    </div>
    <div v-if="goal.metric.kind !== 'none'" class="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
      <label class="flex flex-col gap-1">
        <span class="opacity-60">{{ t('goals.initial') }}</span>
        <OvInlineText :value="String(goal.metric.initial)" :label="t('goals.initial')" @commit="(v) => setMetric({ initial: num(v) })" />
      </label>
      <label class="flex flex-col gap-1">
        <span class="opacity-60">{{ t('goals.current') }}</span>
        <OvInlineText
          v-if="manual"
          :value="String(goal.metric.current)"
          :label="t('goals.current')"
          data-testid="goal-current"
          @commit="(v) => ctx.commands.execute('goal.setProgress', { id: goal.id, current: num(v) })"
        />
        <span v-else class="px-1.5">{{ current }} {{ unit }}</span>
      </label>
      <label class="flex flex-col gap-1">
        <span class="opacity-60">{{ t('goals.target') }}</span>
        <OvInlineText :value="String(goal.metric.target)" :label="t('goals.target')" @commit="(v) => setMetric({ target: num(v) })" />
      </label>
      <label v-if="goal.metric.kind !== 'percent'" class="flex flex-col gap-1">
        <span class="opacity-60">{{ t('goals.unit') }}</span>
        <OvInlineText
          :value="goal.metric.unit ?? ''"
          :label="t('goals.unit')"
          :placeholder="goal.metric.kind === 'currency' ? '€' : ''"
          @commit="(v) => setMetric({ unit: v })"
        />
      </label>
    </div>
    <p v-if="!manual" class="text-xs opacity-60">{{ t(`goals.sourceHint.${goal.metric.source}`) }}</p>
  </section>
</template>
