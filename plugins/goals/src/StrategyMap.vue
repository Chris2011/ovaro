<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Goal, PluginContext, Workspace } from '@/plugin-api';
import { OvButton, OvProgress } from '@/shared/ui';
import { goalProgress } from './progress';
import StatusChip from './StatusChip.vue';

/** The strategy map: goals as a tree, parents above their sub-goals, joined by SVG connectors. */
const { ctx, goals } = defineProps<{ ctx: PluginContext; goals: Goal[] }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const W = 220;
const H = 96;
const GX = 24;
const GY = 56;

const layout = computed(() => {
  const shown = new Set(goals.map((g) => g.id));
  const nodes: { goal: Goal; x: number; y: number }[] = [];
  const links: { from: Goal; to: Goal }[] = [];
  let slot = 0;
  const place = (goal: Goal, depth: number): number => {
    const children = goals.filter((g) => g.parentId === goal.id);
    const xs = children.map((c) => {
      links.push({ from: goal, to: c });
      return place(c, depth + 1);
    });
    const x = xs.length ? (xs[0]! + xs[xs.length - 1]!) / 2 : slot++;
    nodes.push({ goal, x: x * (W + GX), y: depth * (H + GY) });
    return x;
  };
  goals.filter((g) => !g.parentId || !shown.has(g.parentId)).forEach((g) => place(g, 0));
  const at = new Map(nodes.map((n) => [n.goal.id, n]));
  const paths = links.map(({ from, to }) => {
    const a = at.get(from.id)!;
    const b = at.get(to.id)!;
    const [x1, y1, x2, y2] = [a.x + W / 2, a.y + H, b.x + W / 2, b.y];
    const my = (y2 - y1) / 2;
    return { id: `${from.id}-${to.id}`, d: `M${x1} ${y1} C${x1} ${y1 + my} ${x2} ${y2 - my} ${x2} ${y2}` };
  });
  const width = Math.max(W, ...nodes.map((n) => n.x + W));
  const height = Math.max(H, ...nodes.map((n) => n.y + H));
  return { nodes, paths, width, height };
});
</script>

<template>
  <div class="overflow-auto rounded-box border border-base-300 bg-base-200/40 p-6" data-testid="goals-map">
    <div class="relative" :style="{ width: `${layout.width}px`, height: `${layout.height}px` }">
      <svg class="absolute inset-0" :width="layout.width" :height="layout.height" aria-hidden="true">
        <path
          v-for="p in layout.paths"
          :key="p.id"
          :d="p.d"
          fill="none"
          stroke="var(--color-base-content)"
          stroke-opacity="0.3"
          stroke-width="1.5"
        />
      </svg>
      <OvButton
        v-for="n in layout.nodes"
        :key="n.goal.id"
        variant="bare"
        :to="`/goals/${n.goal.id}`"
        class="absolute flex flex-col gap-1.5 rounded-box border border-base-300 bg-base-100 p-3 text-left shadow-sm hover:border-primary"
        :style="{ left: `${n.x}px`, top: `${n.y}px`, width: `${W}px`, height: `${H}px` }"
      >
        <!-- shrink-0: a truncated line in a card of fixed height would otherwise shrink to nothing -->
        <span class="shrink-0 truncate text-sm font-medium">{{ n.goal.name }}</span>
        <span class="flex items-center gap-2">
          <OvProgress :value="goalProgress(ws, n.goal)" :max="100" :label="t('goals.progress')" />
          <span class="shrink-0 text-xs whitespace-nowrap tabular-nums">{{ goalProgress(ws, n.goal) }} %</span>
        </span>
        <span class="flex items-center justify-between text-xs opacity-80"
          ><span>{{ n.goal.timePeriod }}</span
          ><StatusChip :status="n.goal.status"
        /></span>
      </OvButton>
    </div>
  </div>
</template>
