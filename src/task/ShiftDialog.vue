<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { daysBetween, fromIsoDate } from '@/shared/dates';
import { OvButton, OvDialog } from '@/shared/ui';
import { shiftPlan, type Dated } from '@/workspace/schedule';
import { useWorkspaceStore } from '@/workspace/workspaceStore';

/**
 * Asks before a date change moves the tasks waiting for a task: lists each task with its current and proposed dates
 * and the days it moves. "Move all" shifts them in one undo step, "Only this task" changes the one task.
 * `request` is the change (task id plus new dates); the dialog is open while it is set.
 */
const request = defineModel<({ id: string } & Dated) | undefined>({ required: true });
const { t, locale } = useI18n();
const { run } = useServices();
const store = useWorkspaceStore();

const open = computed({ get: () => !!request.value, set: (v) => !v && (request.value = undefined) });
const moves = computed(() => {
  const r = request.value;
  if (!r) {
    return [];
  }
  return Object.entries(shiftPlan(store.ws.tasks, r.id, r)).flatMap(([id, next]) => {
    const task = store.ws.tasks[id];
    const before = task?.dueOn ?? task?.startOn;
    const after = next.dueOn ?? next.startOn;
    return task && id !== r.id && before && after
      ? [{ id, name: task.name, from: span(task), to: span(next), days: daysBetween(before, after) }]
      : [];
  });
});
const moved = computed(() => (request.value ? store.ws.tasks[request.value.id]?.name : '') ?? '');

const day = (iso: string) => fromIsoDate(iso).toLocaleDateString(locale.value, { day: 'numeric', month: 'short' });
const span = (d: Dated) =>
  [d.startOn, d.dueOn]
    .filter((x): x is string => !!x)
    .map(day)
    .join(' – ');

async function apply(all: boolean) {
  const r = request.value;
  request.value = undefined;
  if (r) {
    await run(all ? 'task.shift' : 'task.update', {
      id: r.id,
      ...(r.startOn && { startOn: r.startOn }),
      ...(r.dueOn && { dueOn: r.dueOn }),
    });
  }
}
</script>

<template>
  <OvDialog v-model:open="open" :label="t('task.shift.title')" :close-label="t('task.shift.cancel')" data-testid="shift-dialog">
    <div class="space-y-4 p-5">
      <h2 class="font-display text-lg font-semibold">{{ t('task.shift.title') }}</h2>
      <p class="text-sm">{{ t('task.shift.intro', { name: moved || t('task.untitled'), count: moves.length }, moves.length) }}</p>
      <ul class="max-h-64 divide-y divide-base-200 overflow-y-auto rounded-box border border-base-300 text-sm">
        <li v-for="m in moves" :key="m.id" class="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-2" data-testid="shift-row">
          <span class="min-w-0 flex-1 truncate font-medium">{{ m.name || t('task.untitled') }}</span>
          <span class="opacity-60 line-through">{{ m.from }}</span>
          <span>{{ m.to }}</span>
          <span class="text-xs text-warning">{{ t('task.shift.days', { n: m.days }, m.days) }}</span>
        </li>
      </ul>
      <div class="flex flex-wrap justify-end gap-2">
        <OvButton @click="open = false">{{ t('task.shift.cancel') }}</OvButton>
        <OvButton variant="outline" data-testid="shift-only" @click="apply(false)">{{ t('task.shift.only') }}</OvButton>
        <OvButton variant="primary" data-testid="shift-all" @click="apply(true)">{{ t('task.shift.all') }}</OvButton>
      </div>
    </div>
  </OvDialog>
</template>
