<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { dates, queries, type Portfolio, type PluginContext, type Workspace } from '@/plugin-api';
import { OvButton, OvEmpty, bgOf } from '@/shared/ui';
import { rowsOf } from './rows';

/** The Timeline tab: a bar per project (or nested portfolio) from start to due date, milestones as diamonds. */
const { ctx, portfolio } = defineProps<{ ctx: PluginContext; portfolio: Portfolio }>();
const { t, locale } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const today = dates.today();
const rows = computed(() =>
  rowsOf(ws.value, portfolio).map((r) => ({
    ...r,
    from: r.startOn ?? r.dueOn,
    milestones: r.projectIds.flatMap((id) => queries.projectTasksDeep(ws.value, id)).filter((x) => x.type === 'milestone' && x.dueOn),
  })),
);
const range = computed(() => {
  const all = rows.value.flatMap((r) => [r.from, r.dueOn, ...r.milestones.map((m) => m.dueOn)]).filter((d): d is string => !!d);
  if (!all.length) {
    return undefined;
  }
  all.sort();
  const from = dates.addDays(all[0]!, -3);
  const to = dates.addDays(all[all.length - 1]!, 3);
  return { from, to, days: Math.max(1, dates.daysBetween(from, to)) };
});
const pos = (iso: string) => (range.value ? (dates.daysBetween(range.value.from, iso) / range.value.days) * 100 : 0);
/** First day of each month inside the range, for the scale. */
const months = computed(() => {
  if (!range.value) {
    return [];
  }
  const out: string[] = [];
  for (let d = `${range.value.from.slice(0, 7)}-01`; d <= range.value.to; d = dates.addMonths(d, 1)) {
    if (d >= range.value.from) {
      out.push(d);
    }
  }
  return out;
});
const day = (iso: string) => dates.fromIsoDate(iso).toLocaleDateString(locale.value, { day: 'numeric', month: 'short' });
const month = (iso: string) => dates.fromIsoDate(iso).toLocaleDateString(locale.value, { month: 'short', year: '2-digit' });
</script>

<template>
  <section class="p-6">
    <OvEmpty v-if="!range" icon="timeline" :title="t('portfolios.noDates')" :text="t('portfolios.noDatesText')" />
    <div v-else class="overflow-x-auto rounded-box border border-base-300">
      <div class="min-w-[720px]">
        <div class="relative ml-48 h-7 border-b border-base-300 text-xs opacity-70" aria-hidden="true">
          <span v-for="m in months" :key="m" class="absolute top-1.5 border-l border-base-300 pl-1" :style="{ left: `${pos(m)}%` }">{{
            month(m)
          }}</span>
        </div>
        <div class="relative">
          <ul>
            <li v-for="r in rows" :key="r.item" class="flex h-11 items-center border-b border-base-300 last:border-b-0">
              <OvButton variant="bare" :to="r.to" class="w-48 shrink-0 truncate px-3 text-left text-sm hover:underline">{{
                r.name
              }}</OvButton>
              <div class="relative h-full flex-1">
                <span
                  v-if="r.from && r.dueOn"
                  class="absolute top-3 h-5 min-w-1 rounded-md opacity-80"
                  :class="bgOf(r.color)"
                  :style="{ left: `${pos(r.from)}%`, width: `${Math.max(0.5, pos(r.dueOn) - pos(r.from))}%` }"
                  :title="`${r.name}: ${day(r.from)} – ${day(r.dueOn)}`"
                  role="img"
                  :aria-label="`${r.name}: ${day(r.from)} – ${day(r.dueOn)}, ${r.percent} %`"
                >
                  <span class="absolute inset-y-0 left-0 rounded-md bg-base-content/25" :style="{ width: `${r.percent}%` }" />
                </span>
                <span
                  v-for="m in r.milestones"
                  :key="m.id"
                  class="absolute top-3.5 size-3.5 -translate-x-1/2 rotate-45 border border-base-100"
                  :class="m.completed ? 'bg-success' : 'bg-base-content'"
                  :style="{ left: `${pos(m.dueOn!)}%` }"
                  role="img"
                  :aria-label="`${t('portfolios.milestone')}: ${m.name}, ${day(m.dueOn!)}`"
                  :title="`${m.name} (${day(m.dueOn!)})`"
                />
              </div>
            </li>
          </ul>
          <span
            v-if="today >= range.from && today <= range.to"
            class="pointer-events-none absolute inset-y-0 w-px bg-error"
            :style="{ left: `calc(12rem + (100% - 12rem) * ${pos(today) / 100})` }"
            aria-hidden="true"
          />
        </div>
      </div>
    </div>
  </section>
</template>
