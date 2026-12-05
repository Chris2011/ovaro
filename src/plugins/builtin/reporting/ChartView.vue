<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { dates, type Chart, type Id, type PluginContext, type Workspace } from '@/plugin-api';
import { OvButton, OvEmpty, OvPopover } from '@/shared/ui';
import { aggregate, burnSeries, total, type Bucket } from './aggregate';

/**
 * One chart drawn in plain SVG (bar, column, line, lollipop, donut, burn-up, burn-down) or as a big number. Bars are
 * focusable; Enter or a click lists what is behind them. A visually hidden table carries the numbers for screen readers.
 */
const { ctx, chart, scope } = defineProps<{ ctx: PluginContext; chart: Chart; scope?: Id[] }>();
const { t, locale } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const W = 600;
const PALETTE = [
  'var(--color-primary)',
  'var(--color-c-aqua)',
  'var(--color-c-orange)',
  'var(--color-c-green)',
  'var(--color-c-purple)',
  'var(--color-c-hot-pink)',
  'var(--color-c-yellow-orange)',
  'var(--color-c-blue)',
];
const TEXT = 'var(--color-base-content)';

const burn = computed(() => chart.kind === 'burnup' || chart.kind === 'burndown');
const buckets = computed(() => (burn.value || chart.kind === 'number' ? [] : aggregate(ws.value, chart, scope)));
const series = computed(() => (burn.value ? burnSeries(ws.value, chart, scope) : []));
const number = computed(() => (chart.kind === 'number' ? total(ws.value, chart, scope) : 0));
const max = computed(() => Math.max(1, ...buckets.value.map((b) => b.value)));

const day = (iso: string) => dates.fromIsoDate(iso).toLocaleDateString(locale.value, { day: 'numeric', month: 'short' });
const label = (b: Bucket) => (b.i18n ? t(b.label) : chart.groupBy === 'week' ? day(b.label) : b.label);
const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const fmt = (v: number) => (chart.measure === 'minutes' ? `${(v / 60).toFixed(1)} h` : String(Math.round(v * 100) / 100));
const colorOf = (b: Bucket, i: number) =>
  b.color && b.color !== 'none' ? `var(--color-c-${b.color})` : (PALETTE[i % PALETTE.length] ?? TEXT);

// Column and line: one slot per bucket along x.
const CH = 240;
const slot = computed(() => (W - 40) / Math.max(1, buckets.value.length));
const colX = (i: number) => 30 + i * slot.value + slot.value / 2;
const colY = (v: number) => CH - 40 - (v / max.value) * (CH - 70);
// Bar and lollipop: one row per bucket.
const ROW = 28;
const barH = computed(() => Math.max(60, buckets.value.length * ROW + 10));
const barW = (v: number) => (v / max.value) * (W - 210);
// Donut: circles with dash arrays, legend on the right.
const R = 80;
const C = 2 * Math.PI * R;
const donutH = computed(() => Math.max(240, buckets.value.length * 22 + 20));
const sum = computed(() => buckets.value.reduce((n, b) => n + b.value, 0) || 1);
const arcs = computed(() => {
  let offset = 0;
  return buckets.value.map((b, i) => {
    const len = (b.value / sum.value) * C;
    const arc = { b, i, dash: `${len} ${C - len}`, offset: -offset };
    offset += len;
    return arc;
  });
});
// Burn-up / burn-down: lines over the weeks.
const burnMax = computed(() => Math.max(1, ...series.value.map((p) => p.total)));
const bx = (i: number) => 40 + (i * (W - 60)) / Math.max(1, series.value.length - 1);
const by = (v: number) => CH - 40 - (v / burnMax.value) * (CH - 70);
const line = (values: number[]) => values.map((v, i) => `${bx(i)},${by(v)}`).join(' ');

const open = shallowRef(false);
const selected = shallowRef<Bucket>();
function drill(b: Bucket) {
  selected.value = b;
  open.value = true;
}
/** What a bucket holds, as clickable entries: tasks open in the pane, projects and goals on their page. */
const entries = computed(() =>
  (selected.value?.ids ?? []).slice(0, 100).map((id) => {
    if (chart.source === 'projects') {
      return { id, name: ws.value.projects[id]?.name ?? '?', to: `/projects/${id}` };
    }
    if (chart.source === 'goals') {
      return { id, name: ws.value.goals[id]?.name ?? '?', to: `/goals/${id}` };
    }
    const entry = chart.source === 'time' ? ws.value.timeEntries[id] : undefined;
    const taskId = entry?.taskId ?? id;
    const name = ws.value.tasks[taskId]?.name ?? '?';
    return { id, name: entry ? `${name} · ${fmt(entry.minutes)} · ${day(entry.date)}` : name, taskId };
  }),
);
async function show(e: { taskId?: string; to?: string }) {
  open.value = false;
  await (e.taskId ? ctx.ui.openTask(e.taskId) : ctx.ui.navigate(e.to!));
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <p v-if="chart.kind === 'number'" class="py-8 text-center font-display text-5xl font-semibold tabular-nums" data-testid="chart-number">
      {{ fmt(number) }}
    </p>
    <OvEmpty v-else-if="!burn && !buckets.length" icon="chart" :title="t('reporting.noData')" />

    <svg
      v-else-if="chart.kind === 'column' || chart.kind === 'line'"
      :viewBox="`0 0 ${W} ${CH}`"
      class="h-auto w-full"
      role="img"
      :aria-label="chart.title"
    >
      <line x1="20" :x2="W - 10" :y1="CH - 40" :y2="CH - 40" :stroke="TEXT" stroke-opacity="0.2" />
      <polyline
        v-if="chart.kind === 'line'"
        :points="buckets.map((b, i) => `${colX(i)},${colY(b.value)}`).join(' ')"
        fill="none"
        stroke="var(--color-primary)"
        stroke-width="2.5"
      />
      <g
        v-for="(b, i) in buckets"
        :key="b.key"
        role="button"
        tabindex="0"
        class="cursor-pointer outline-none focus-visible:opacity-70 hover:opacity-80"
        :aria-label="`${label(b)}: ${fmt(b.value)}`"
        @click="drill(b)"
        @keydown.enter.prevent="drill(b)"
        @keydown.space.prevent="drill(b)"
      >
        <rect
          v-if="chart.kind === 'column'"
          :x="colX(i) - Math.min(24, slot * 0.35)"
          :y="colY(b.value)"
          :width="Math.min(48, slot * 0.7)"
          :height="CH - 40 - colY(b.value)"
          :fill="colorOf(b, i)"
          rx="3"
        />
        <circle v-else :cx="colX(i)" :cy="colY(b.value)" r="5" fill="var(--color-primary)" />
        <text :x="colX(i)" :y="colY(b.value) - 8" text-anchor="middle" font-size="12" :fill="TEXT">{{ fmt(b.value) }}</text>
        <text :x="colX(i)" :y="CH - 20" text-anchor="middle" font-size="11" :fill="TEXT" fill-opacity="0.7">
          {{ short(label(b), Math.max(4, Math.floor(slot / 7))) }}
        </text>
      </g>
    </svg>

    <svg
      v-else-if="chart.kind === 'bar' || chart.kind === 'lollipop'"
      :viewBox="`0 0 ${W} ${barH}`"
      class="h-auto w-full"
      role="img"
      :aria-label="chart.title"
    >
      <g
        v-for="(b, i) in buckets"
        :key="b.key"
        role="button"
        tabindex="0"
        class="cursor-pointer outline-none focus-visible:opacity-70 hover:opacity-80"
        :aria-label="`${label(b)}: ${fmt(b.value)}`"
        @click="drill(b)"
        @keydown.enter.prevent="drill(b)"
        @keydown.space.prevent="drill(b)"
      >
        <text x="0" :y="i * ROW + 19" font-size="12" :fill="TEXT">{{ short(label(b), 22) }}</text>
        <rect
          v-if="chart.kind === 'bar'"
          x="150"
          :y="i * ROW + 6"
          :width="Math.max(2, barW(b.value))"
          height="18"
          :fill="colorOf(b, i)"
          rx="3"
        />
        <template v-else>
          <line x1="150" :x2="150 + barW(b.value)" :y1="i * ROW + 15" :y2="i * ROW + 15" :stroke="colorOf(b, i)" stroke-width="2" />
          <circle :cx="150 + barW(b.value)" :cy="i * ROW + 15" r="6" :fill="colorOf(b, i)" />
        </template>
        <text :x="158 + barW(b.value) + (chart.kind === 'lollipop' ? 4 : 0)" :y="i * ROW + 19" font-size="12" :fill="TEXT">
          {{ fmt(b.value) }}
        </text>
      </g>
    </svg>

    <svg v-else-if="chart.kind === 'donut'" :viewBox="`0 0 ${W} ${donutH}`" class="h-auto w-full" role="img" :aria-label="chart.title">
      <g transform="rotate(-90 120 120)">
        <circle
          v-for="a in arcs"
          :key="a.b.key"
          cx="120"
          cy="120"
          :r="R"
          fill="none"
          :stroke="colorOf(a.b, a.i)"
          stroke-width="34"
          :stroke-dasharray="a.dash"
          :stroke-dashoffset="a.offset"
          class="cursor-pointer hover:opacity-80"
          @click="drill(a.b)"
        />
      </g>
      <text x="120" y="128" text-anchor="middle" font-size="24" font-weight="600" :fill="TEXT">{{ fmt(sum) }}</text>
      <g
        v-for="a in arcs"
        :key="`legend-${a.b.key}`"
        role="button"
        tabindex="0"
        class="cursor-pointer outline-none focus-visible:opacity-70 hover:opacity-80"
        :aria-label="`${label(a.b)}: ${fmt(a.b.value)}`"
        @click="drill(a.b)"
        @keydown.enter.prevent="drill(a.b)"
        @keydown.space.prevent="drill(a.b)"
      >
        <rect x="260" :y="a.i * 22 + 12" width="12" height="12" rx="2" :fill="colorOf(a.b, a.i)" />
        <text x="280" :y="a.i * 22 + 22" font-size="12" :fill="TEXT">{{ short(label(a.b), 34) }} · {{ fmt(a.b.value) }}</text>
      </g>
    </svg>

    <svg v-else :viewBox="`0 0 ${W} ${CH}`" class="h-auto w-full" role="img" :aria-label="chart.title">
      <line x1="30" :x2="W - 10" :y1="CH - 40" :y2="CH - 40" :stroke="TEXT" stroke-opacity="0.2" />
      <template v-if="chart.kind === 'burnup'">
        <polyline
          :points="line(series.map((p) => p.total))"
          fill="none"
          :stroke="TEXT"
          stroke-opacity="0.5"
          stroke-width="2"
          stroke-dasharray="4 3"
        />
        <polyline :points="line(series.map((p) => p.done))" fill="none" stroke="var(--color-primary)" stroke-width="2.5" />
      </template>
      <polyline v-else :points="line(series.map((p) => p.total - p.done))" fill="none" stroke="var(--color-primary)" stroke-width="2.5" />
      <text
        v-for="(p, i) in series"
        :key="p.date"
        :x="bx(i)"
        :y="CH - 20"
        text-anchor="middle"
        font-size="10"
        :fill="TEXT"
        fill-opacity="0.7"
      >
        {{ i % 2 ? '' : day(p.date) }}
      </text>
      <text x="30" y="16" font-size="11" :fill="TEXT" fill-opacity="0.7">
        {{
          chart.kind === 'burnup'
            ? `${t('reporting.legend.total')} – – · ${t('reporting.legend.done')} ——`
            : t('reporting.legend.remaining')
        }}
      </text>
    </svg>

    <OvPopover
      v-if="!burn && chart.kind !== 'number' && buckets.length"
      v-model:open="open"
      :width="320"
      :label="selected ? label(selected) : chart.title"
    >
      <template #trigger>
        <p class="text-xs opacity-60 print:hidden">
          {{ selected && open ? t('reporting.showing', { name: label(selected), n: selected.ids.length }) : t('reporting.drillHint') }}
        </p>
      </template>
      <ul class="flex flex-col">
        <li v-for="e in entries" :key="e.id">
          <OvButton variant="bare" class="block w-full truncate rounded-md px-3 py-1.5 text-left hover:bg-base-200" @click="show(e)">{{
            e.name
          }}</OvButton>
        </li>
        <li v-if="!entries.length" class="px-3 py-1.5 opacity-60">{{ t('reporting.nothing') }}</li>
      </ul>
    </OvPopover>

    <table class="sr-only">
      <caption>
        {{
          chart.title
        }}
      </caption>
      <template v-if="burn">
        <tr>
          <th scope="col">{{ t('reporting.week') }}</th>
          <th scope="col">{{ t('reporting.legend.total') }}</th>
          <th scope="col">{{ t('reporting.legend.done') }}</th>
        </tr>
        <tr v-for="p in series" :key="p.date">
          <td>{{ day(p.date) }}</td>
          <td>{{ p.total }}</td>
          <td>{{ p.done }}</td>
        </tr>
      </template>
      <template v-else>
        <tr>
          <th scope="col">{{ t('reporting.group') }}</th>
          <th scope="col">{{ t('reporting.value') }}</th>
        </tr>
        <tr v-if="chart.kind === 'number'">
          <td>{{ t('reporting.total') }}</td>
          <td>{{ fmt(number) }}</td>
        </tr>
        <tr v-for="b in buckets" :key="b.key">
          <td>{{ label(b) }}</td>
          <td>{{ fmt(b.value) }}</td>
        </tr>
      </template>
    </table>
  </div>
</template>
