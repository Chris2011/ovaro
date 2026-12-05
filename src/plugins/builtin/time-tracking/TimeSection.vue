<script setup lang="ts">
import { useIntervalFn, useNow } from '@vueuse/core';
import { computed, shallowRef, type ShallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { dates, type PluginContext, type Task, type Workspace } from '@/plugin-api';
import { OvButton, OvIcon, OvIconButton, OvInlineText, OvInput, OvProgress } from '@/shared/ui';
import { formatMinutes, parseDuration } from './duration';
import type { Timer } from './index';

/** Time tracking in the task pane: estimate, time spent, a start / stop timer and the time entries. */
const { ctx, task, timer } = defineProps<{ ctx: PluginContext; task: Task; timer: ShallowRef<Timer> }>();
const { t, locale } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const now = useNow({ scheduler: (cb) => useIntervalFn(cb, 1000) });
const entries = computed(() =>
  Object.values(ws.value.timeEntries)
    .filter((e) => e.taskId === task.id)
    .sort((a, b) => b.date.localeCompare(a.date)),
);
const spent = computed(() => entries.value.reduce((n, e) => n + e.minutes, 0));
const running = computed(() => timer.value?.taskId === task.id);
const elapsed = computed(() => (running.value ? Math.max(0, now.value.getTime() - new Date(timer.value!.startedAt).getTime()) : 0));
const clock = computed(() => {
  const s = Math.floor(elapsed.value / 1000);
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':');
});
const run = (id: string, params: Record<string, unknown>) => ctx.commands.execute(id, params);
const day = (iso: string) => dates.fromIsoDate(iso).toLocaleDateString(locale.value, { day: 'numeric', month: 'short' });

function setEstimate(text: string) {
  const m = text.trim() ? parseDuration(text) : null;
  if (m !== undefined) {
    void run('task.update', { id: task.id, estimateMinutes: m });
  }
}
/** Stops the running timer (of any task) and logs its time. */
async function stop() {
  const current = timer.value;
  timer.value = null;
  if (current) {
    const minutes = Math.min(24 * 60, Math.max(1, Math.round((Date.now() - new Date(current.startedAt).getTime()) / 60_000)));
    await run('time.add', { taskId: current.taskId, minutes, date: dates.today() });
  }
}
async function start() {
  await stop();
  timer.value = { taskId: task.id, startedAt: new Date().toISOString() };
}

const amount = shallowRef('');
const date = shallowRef(dates.today());
const note = shallowRef('');
async function add() {
  const minutes = parseDuration(amount.value);
  if (!minutes) {
    ctx.ui.toast({ kind: 'error', text: 'time-tracking.badDuration' });
    return;
  }
  if ((await run('time.add', { taskId: task.id, minutes, date: date.value, note: note.value })).ok) {
    amount.value = '';
    note.value = '';
  }
}
function setMinutes(id: string, text: string) {
  const minutes = parseDuration(text);
  if (minutes) {
    void run('time.update', { id, minutes });
  }
}
</script>

<template>
  <section class="flex flex-col gap-3" :aria-label="t('time-tracking.title')" data-testid="time-section">
    <header class="flex items-center gap-2">
      <OvIcon name="timer" class="opacity-60" />
      <h3 class="flex-1 text-sm font-semibold">{{ t('time-tracking.title') }}</h3>
      <OvButton v-if="running" size="xs" variant="error" data-testid="timer-stop" @click="stop"
        ><OvIcon name="close" />{{ t('time-tracking.stop') }} · {{ clock }}</OvButton
      >
      <OvButton v-else size="xs" variant="outline" data-testid="timer-start" @click="start"
        ><OvIcon name="play" />{{ t('time-tracking.start') }}</OvButton
      >
    </header>
    <div class="grid grid-cols-2 gap-3 text-sm">
      <label class="flex flex-col gap-1">
        <span class="text-xs opacity-60">{{ t('time-tracking.estimate') }}</span>
        <OvInlineText
          :value="task.estimateMinutes ? formatMinutes(task.estimateMinutes) : ''"
          :placeholder="t('time-tracking.durationPlaceholder')"
          :label="t('time-tracking.estimate')"
          @commit="setEstimate"
        />
      </label>
      <div class="flex flex-col gap-1">
        <span class="text-xs opacity-60">{{ t('time-tracking.spent') }}</span>
        <span class="px-1.5" :class="task.estimateMinutes && spent > task.estimateMinutes ? 'text-error' : ''">{{
          formatMinutes(spent)
        }}</span>
      </div>
    </div>
    <OvProgress
      v-if="task.estimateMinutes"
      :value="Math.min(spent, task.estimateMinutes)"
      :max="task.estimateMinutes"
      :label="t('time-tracking.spentOfEstimate')"
    />
    <form class="flex flex-wrap items-center gap-2" @submit.prevent="add">
      <OvInput
        v-model="amount"
        size="sm"
        class="w-24"
        :aria-label="t('time-tracking.duration')"
        :placeholder="t('time-tracking.durationPlaceholder')"
      />
      <OvInput v-model="date" type="date" size="sm" class="w-40" :aria-label="t('time-tracking.date')" />
      <OvInput
        v-model="note"
        size="sm"
        class="min-w-0 flex-1"
        :aria-label="t('time-tracking.note')"
        :placeholder="t('time-tracking.note')"
      />
      <OvButton size="sm" type="submit" data-testid="time-add">{{ t('time-tracking.log') }}</OvButton>
    </form>
    <ul v-if="entries.length" class="flex flex-col divide-y divide-base-300 text-sm">
      <li v-for="e in entries" :key="e.id" class="flex items-center gap-2 py-1">
        <span class="w-16 shrink-0 text-xs opacity-60">{{ day(e.date) }}</span>
        <span class="w-24 shrink-0 truncate text-xs">{{ ws.users[e.userId]?.name }}</span>
        <OvInlineText
          class="w-24 shrink-0"
          :value="formatMinutes(e.minutes)"
          :label="t('time-tracking.duration')"
          @commit="(v) => setMinutes(e.id, v)"
        />
        <OvInlineText
          class="min-w-0 flex-1"
          :value="e.note ?? ''"
          :placeholder="t('time-tracking.note')"
          :label="t('time-tracking.note')"
          @commit="(v) => run('time.update', { id: e.id, note: v })"
        />
        <OvIconButton size="xs" :label="t('time-tracking.deleteEntry')" @click="run('time.delete', { id: e.id })"
          ><OvIcon name="delete"
        /></OvIconButton>
      </li>
    </ul>
  </section>
</template>
