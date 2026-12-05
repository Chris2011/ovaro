<script setup lang="ts">
import { computed, type ShallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { queries, type Id, type PluginContext, type Workspace } from '@/plugin-api';
import { OvButton, OvColorDot, OvInput, OvProgress } from '@/shared/ui';
import type { Budgets } from './index';

/** Budget hours and hourly rate per project, with the time spent against them. */
const { ctx, budgets } = defineProps<{ ctx: PluginContext; budgets: ShallowRef<Budgets> }>();
const { t, locale } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const rows = computed(() => {
  const byTask = new Map<Id, number>();
  for (const e of Object.values(ws.value.timeEntries)) {
    byTask.set(e.taskId, (byTask.get(e.taskId) ?? 0) + e.minutes);
  }
  return Object.values(ws.value.projects)
    .filter((p) => p.kind === 'project' && !p.archived)
    .map((p) => {
      const spent = queries.projectTasksDeep(ws.value, p.id).reduce((n, task) => n + (byTask.get(task.id) ?? 0), 0) / 60;
      const { hours, rate } = budgets.value[p.id] ?? {};
      return { p, spent: Math.round(spent * 100) / 100, hours, rate, over: !!hours && spent > hours };
    });
});
const money = (n: number) => n.toLocaleString(locale.value, { maximumFractionDigits: 2 });
function set(projectId: Id, key: 'hours' | 'rate', text: string) {
  const n = Number(text.replace(',', '.'));
  budgets.value = { ...budgets.value, [projectId]: { ...budgets.value[projectId], [key]: text.trim() && n >= 0 ? n : undefined } };
}
</script>

<template>
  <section class="flex flex-col gap-3 py-4" data-testid="budgets">
    <div class="overflow-x-auto rounded-box border border-base-300">
      <table class="w-full text-sm">
        <thead class="bg-base-200/60 text-left text-xs opacity-80">
          <tr>
            <th class="px-3 py-2 font-medium">{{ t('time-tracking.project') }}</th>
            <th class="px-3 py-2 font-medium">{{ t('time-tracking.budgetHours') }}</th>
            <th class="px-3 py-2 font-medium">{{ t('time-tracking.rate') }}</th>
            <th class="px-3 py-2 font-medium">{{ t('time-tracking.spentVsBudget') }}</th>
            <th class="px-3 py-2 text-right font-medium">{{ t('time-tracking.cost') }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-base-300">
          <tr v-for="r in rows" :key="r.p.id">
            <td class="px-3 py-2">
              <OvButton variant="bare" :to="`/projects/${r.p.id}`" class="flex items-center gap-2 hover:underline"
                ><OvColorDot :color="r.p.color" />{{ r.p.name }}</OvButton
              >
            </td>
            <td class="px-3 py-1.5">
              <OvInput
                type="number"
                size="sm"
                class="w-24"
                min="0"
                :model-value="r.hours ?? ''"
                :aria-label="t('time-tracking.budgetOf', { name: r.p.name })"
                @change="(e: Event) => set(r.p.id, 'hours', (e.target as HTMLInputElement).value)"
              />
            </td>
            <td class="px-3 py-1.5">
              <OvInput
                type="number"
                size="sm"
                class="w-24"
                min="0"
                :model-value="r.rate ?? ''"
                :aria-label="t('time-tracking.rateOf', { name: r.p.name })"
                @change="(e: Event) => set(r.p.id, 'rate', (e.target as HTMLInputElement).value)"
              />
            </td>
            <td class="min-w-56 px-3 py-1.5">
              <span class="flex items-center gap-2">
                <OvProgress
                  v-if="r.hours"
                  :value="Math.min(r.spent, r.hours)"
                  :max="r.hours"
                  :label="t('time-tracking.spentOf', { name: r.p.name })"
                />
                <span class="text-xs whitespace-nowrap tabular-nums" :class="r.over ? 'font-semibold text-error' : ''"
                  >{{ r.spent }} h{{ r.hours ? ` / ${r.hours} h` : '' }}</span
                >
              </span>
            </td>
            <td class="px-3 py-1.5 text-right whitespace-nowrap tabular-nums" :class="r.over ? 'text-error' : ''">
              <template v-if="r.rate"
                >{{ money(r.spent * r.rate) }}<span v-if="r.hours" class="opacity-60"> / {{ money(r.hours * r.rate) }}</span></template
              >
              <span v-else class="opacity-40">–</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="text-xs opacity-60">{{ t('time-tracking.budgetHint') }}</p>
  </section>
</template>
