<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { dates, type Id, type PluginContext, type TimeEntry, type Workspace } from '@/plugin-api';
import { OvButton, OvChip, OvIcon, OvIconButton, OvInput, OvSelect } from '@/shared/ui';
import { hours, parseDuration } from './duration';

/**
 * My week as a grid: one row per task, one column per day, hours in the cells (typing changes my time entries).
 * A week handed in is read-only until it is reopened, or rejected by the approver (with a note).
 */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t, locale } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const week = shallowRef(dates.startOfWeek(dates.today()));
const days = computed(() => Array.from({ length: 7 }, (_, i) => dates.addDays(week.value, i)));
const mine = computed(() =>
  Object.values(ws.value.timeEntries).filter((e) => e.userId === ws.value.meId && e.date >= week.value && e.date <= days.value[6]!),
);
const extra = shallowRef<Id[]>([]);
const rows = computed(() => [...new Set([...mine.value.map((e) => e.taskId), ...extra.value])].filter((id) => ws.value.tasks[id]));
const sheet = computed(() => ws.value.timesheets?.[`${ws.value.meId}:${week.value}`]);
const locked = computed(() => !!sheet.value && sheet.value.status !== 'rejected');
const STATUS_COLOR = { submitted: 'blue', approved: 'green', rejected: 'red' } as const;
const entriesOf = (taskId: Id, day: string): TimeEntry[] => mine.value.filter((e) => e.taskId === taskId && e.date === day);
const sum = (list: TimeEntry[]) => list.reduce((n, e) => n + e.minutes, 0);
const rowTotal = (taskId: Id) => sum(mine.value.filter((e) => e.taskId === taskId));
const dayTotal = (day: string) => sum(mine.value.filter((e) => e.date === day));
const head = (iso: string) => dates.fromIsoDate(iso).toLocaleDateString(locale.value, { weekday: 'short', day: 'numeric', month: 'short' });
const addOptions = computed(() => [
  { value: '', label: t('time-tracking.addRow') },
  ...Object.values(ws.value.tasks)
    .filter((x) => x.assigneeId === ws.value.meId && !x.completed && !rows.value.includes(x.id))
    .map((x) => ({ value: x.id, label: x.name })),
]);
const run = (id: string, params: Record<string, unknown>) => ctx.commands.execute(id, params);

/** Sets my time on a task and day: the first entry absorbs the change; below what the others hold, they are replaced. */
async function setDay(taskId: Id, day: string, text: string) {
  const total = text.trim() ? parseDuration(text) : 0;
  if (total === undefined) {
    ctx.ui.toast({ kind: 'error', text: 'time-tracking.badDuration' });
    return;
  }
  const list = entriesOf(taskId, day);
  const current = sum(list);
  if (total === current) {
    return;
  }
  const [first, ...rest] = list;
  const firstMinutes = total - sum(rest);
  if (first && firstMinutes > 0) {
    await run('time.update', { id: first.id, minutes: firstMinutes });
    return;
  }
  for (const e of list) {
    await run('time.delete', { id: e.id });
  }
  if (total > 0) {
    await run('time.add', { taskId, minutes: total, date: day });
  }
}
const toggleSubmitted = () => run(locked.value ? 'timesheet.reopen' : 'timesheet.submit', { week: week.value });
</script>

<template>
  <section class="flex flex-col gap-3 py-4" data-testid="timesheet">
    <div class="flex flex-wrap items-center gap-2">
      <OvIconButton size="sm" :label="t('time-tracking.previousWeek')" @click="week = dates.addDays(week, -7)"
        ><OvIcon name="back"
      /></OvIconButton>
      <strong class="text-sm">{{ t('time-tracking.weekOf', { date: head(week) }) }}</strong>
      <OvIconButton size="sm" :label="t('time-tracking.nextWeek')" @click="week = dates.addDays(week, 7)"
        ><OvIcon name="next"
      /></OvIconButton>
      <OvChip v-if="sheet" :color="STATUS_COLOR[sheet.status]" data-testid="timesheet-status">{{
        t(`time-tracking.status.${sheet.status}`)
      }}</OvChip>
      <span v-if="sheet?.status === 'rejected' && sheet.note" class="text-xs opacity-70">„{{ sheet.note }}“</span>
      <span class="ml-auto flex items-center gap-2">
        <OvSelect
          v-if="!locked"
          model-value=""
          size="sm"
          :label="t('time-tracking.addRow')"
          :options="addOptions"
          @update:model-value="(v) => v && (extra = [...extra, v])"
        />
        <OvButton
          v-if="sheet?.status !== 'approved'"
          size="sm"
          :variant="locked ? 'ghost' : 'primary'"
          data-testid="timesheet-submit"
          @click="toggleSubmitted"
          >{{ locked ? t('time-tracking.reopen') : t('time-tracking.submit') }}</OvButton
        >
      </span>
    </div>
    <div class="overflow-x-auto rounded-box border border-base-300">
      <table class="w-full text-sm">
        <thead class="bg-base-200/60 text-xs opacity-80">
          <tr>
            <th class="px-3 py-2 text-left font-medium">{{ t('time-tracking.task') }}</th>
            <th v-for="d in days" :key="d" class="px-1 py-2 font-medium" :class="dates.isWeekend(d) ? 'opacity-60' : ''">{{ head(d) }}</th>
            <th class="px-3 py-2 text-right font-medium">{{ t('time-tracking.total') }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-base-300">
          <tr v-if="!rows.length">
            <td colspan="9" class="px-3 py-6 text-center opacity-60">{{ t('time-tracking.emptyWeek') }}</td>
          </tr>
          <tr v-for="id in rows" :key="id">
            <td class="max-w-64 px-3 py-1.5">
              <OvButton variant="bare" class="block w-full truncate text-left hover:underline" @click="ctx.ui.openTask(id)">{{
                ws.tasks[id]?.name
              }}</OvButton>
            </td>
            <td v-for="d in days" :key="d" class="px-1 py-1">
              <OvInput
                size="sm"
                class="w-16 text-right"
                :model-value="hours(sum(entriesOf(id, d)))"
                :disabled="locked"
                :aria-label="`${ws.tasks[id]?.name}, ${head(d)}`"
                @change="(e: Event) => setDay(id, d, (e.target as HTMLInputElement).value)"
              />
            </td>
            <td class="px-3 py-1.5 text-right font-medium tabular-nums">{{ hours(rowTotal(id)) || '0' }}</td>
          </tr>
        </tbody>
        <tfoot class="border-t border-base-300 font-medium">
          <tr>
            <td class="px-3 py-2">{{ t('time-tracking.total') }}</td>
            <td v-for="d in days" :key="d" class="px-1 py-2 text-right tabular-nums">{{ hours(dayTotal(d)) }}</td>
            <td class="px-3 py-2 text-right tabular-nums" data-testid="timesheet-total">{{ hours(sum(mine)) || '0' }} h</td>
          </tr>
        </tfoot>
      </table>
    </div>
    <p class="text-xs opacity-60">{{ t('time-tracking.timesheetHint') }}</p>
  </section>
</template>
