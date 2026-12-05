<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { dates, type PluginContext, type Timesheet, type Workspace } from '@/plugin-api';
import { OvAvatar, OvButton, OvEmpty } from '@/shared/ui';
import { hours } from './duration';

/** Timesheets handed in by the team: each with its hours; approve it, or send it back with a note. */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t, locale } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const waiting = computed(() =>
  Object.values(ws.value.timesheets ?? {})
    .filter((s) => s.status === 'submitted')
    .sort((a, b) => a.week.localeCompare(b.week)),
);
const minutesOf = (s: Timesheet) =>
  Object.values(ws.value.timeEntries)
    .filter((e) => e.userId === s.userId && e.date >= s.week && e.date <= dates.addDays(s.week, 6))
    .reduce((n, e) => n + e.minutes, 0);
const day = (iso: string) => dates.fromIsoDate(iso).toLocaleDateString(locale.value, { day: 'numeric', month: 'short' });
function decide(s: Timesheet, approve: boolean) {
  const note = approve ? undefined : window.prompt(t('time-tracking.rejectNote'));
  if (note === null) {
    return;
  }
  void ctx.commands.execute('timesheet.decide', { userId: s.userId, week: s.week, approve, note });
}
</script>

<template>
  <section class="flex flex-col gap-3 py-4" data-testid="timesheet-approvals">
    <p class="text-sm opacity-70">{{ t('time-tracking.approvalsHint') }}</p>
    <OvEmpty v-if="!waiting.length" icon="check-circle" :title="t('time-tracking.noApprovals')" />
    <ul v-else class="flex flex-col divide-y divide-base-300 rounded-box border border-base-300">
      <li v-for="s in waiting" :key="`${s.userId}:${s.week}`" class="flex flex-wrap items-center gap-3 px-4 py-2.5">
        <OvAvatar :name="ws.users[s.userId]?.name" :color="ws.users[s.userId]?.color" size="sm" />
        <span class="min-w-0 flex-1 text-sm">{{
          t('time-tracking.hoursOf', { name: ws.users[s.userId]?.name ?? '?', date: day(s.week), hours: hours(minutesOf(s)) || '0' })
        }}</span>
        <OvButton size="sm" variant="ghost" @click="decide(s, false)">{{ t('time-tracking.reject') }}</OvButton>
        <OvButton size="sm" variant="primary" data-testid="timesheet-approve" @click="decide(s, true)">{{
          t('time-tracking.approve')
        }}</OvButton>
      </li>
    </ul>
  </section>
</template>
