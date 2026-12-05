<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { addDays, startOfWeek, today } from '@/shared/dates';
import { OvButton, OvIcon, OvInput, OvPopover, OvSelect } from '@/shared/ui';
import type { Recurrence } from '@/workspace/types';
import DueLabel from './DueLabel.vue';

/**
 * Due date (and optional start date, time and repeat) in a popover: quick choices (today, tomorrow, next week …) and
 * the browser's date fields. Emits one `change` with what changed.
 */
const {
  due,
  start,
  time,
  recurrence,
  completed = false,
  compact = false,
  withRecurrence = true,
} = defineProps<{
  due?: string;
  start?: string;
  time?: string;
  recurrence?: Recurrence;
  completed?: boolean;
  compact?: boolean;
  withRecurrence?: boolean;
}>();
const emit = defineEmits<{
  change: [value: { dueOn?: string | null; startOn?: string | null; dueTime?: string | null; recurrence?: Recurrence | null }];
}>();
const { t } = useI18n();
const open = shallowRef(false);
const dueDraft = shallowRef(due ?? '');
const startDraft = shallowRef(start ?? '');
const timeDraft = shallowRef(time ?? '');
const repeat = shallowRef<string>(recurrence?.freq ?? 'none');
watch(open, (isOpen) => {
  if (isOpen) {
    dueDraft.value = due ?? '';
    startDraft.value = start ?? '';
    timeDraft.value = time ?? '';
    repeat.value = recurrence?.freq ?? 'none';
  }
});

const now = today();
const quick = computed(() => [
  { key: 'today', date: now },
  { key: 'tomorrow', date: addDays(now, 1) },
  { key: 'nextWeek', date: addDays(startOfWeek(now), 7) },
  { key: 'inTwoWeeks', date: addDays(now, 14) },
]);
const repeatOptions = computed(() =>
  ['none', 'daily', 'weekly', 'monthly', 'yearly'].map((v) => ({ value: v, label: t(`recurrence.${v}`) })),
);

function set(dueOn: string | null) {
  open.value = false;
  emit('change', { dueOn });
}
function apply() {
  open.value = false;
  emit('change', {
    dueOn: dueDraft.value || null,
    startOn: startDraft.value || null,
    dueTime: timeDraft.value || null,
    ...(withRecurrence ? { recurrence: repeat.value === 'none' ? null : { freq: repeat.value as Recurrence['freq'], interval: 1 } } : {}),
  });
}
</script>

<template>
  <OvPopover v-model:open="open" :width="300" :label="t('task.dueDate')">
    <template #trigger="{ toggle }">
      <OvButton
        variant="bare"
        class="flex min-w-0 items-center gap-1.5 rounded-md px-1 py-0.5 hover:bg-base-200"
        :aria-label="t('task.dueDate')"
        data-field="due"
        data-testid="due-picker"
        @click.stop="toggle"
      >
        <OvIcon v-if="!due || !compact" name="calendar" :class="due ? 'opacity-60' : 'opacity-40'" />
        <DueLabel v-if="due" :due="due" :start="start" :completed="completed" />
        <span v-else-if="!compact" class="text-sm opacity-60">{{ t('task.noDueDate') }}</span>
        <OvIcon v-if="recurrence" name="repeat" :size="12" class="opacity-60" />
      </OvButton>
    </template>
    <div class="grid grid-cols-2 gap-1 p-1">
      <OvButton
        v-for="q in quick"
        :key="q.key"
        size="sm"
        variant="ghost"
        class="justify-start"
        :data-testid="`due-${q.key}`"
        @click="set(q.date)"
        >{{ t(`dates.${q.key}`) }}</OvButton
      >
    </div>
    <div class="flex flex-col gap-2 border-t border-base-300 p-2">
      <label class="flex items-center gap-2 text-xs">
        <span class="w-16 opacity-70">{{ t('task.startDate') }}</span>
        <OvInput v-model="startDraft" type="date" size="sm" />
      </label>
      <label class="flex items-center gap-2 text-xs">
        <span class="w-16 opacity-70">{{ t('task.dueDate') }}</span>
        <OvInput v-model="dueDraft" type="date" size="sm" data-testid="due-input" />
      </label>
      <label class="flex items-center gap-2 text-xs">
        <span class="w-16 opacity-70">{{ t('task.dueTime') }}</span>
        <OvInput v-model="timeDraft" type="time" size="sm" />
      </label>
      <label v-if="withRecurrence" class="flex items-center gap-2 text-xs">
        <span class="w-16 opacity-70">{{ t('task.repeat') }}</span>
        <OvSelect v-model="repeat" size="sm" :options="repeatOptions" :label="t('task.repeat')" />
      </label>
      <div class="flex justify-between">
        <OvButton size="sm" variant="ghost" @click="set(null)">{{ t('task.clearDate') }}</OvButton>
        <OvButton size="sm" variant="primary" data-testid="due-apply" @click="apply">{{ t('common.apply') }}</OvButton>
      </div>
    </div>
  </OvPopover>
</template>
