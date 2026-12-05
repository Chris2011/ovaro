<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { Task } from '@/plugin-api';
import { OvButton, OvIcon, OvIconButton } from '@/shared/ui';

/** Side drawer with tasks that have neither start nor due date; "Schedule" puts one on the timeline. */
const { tasks } = defineProps<{ tasks: Task[] }>();
const emit = defineEmits<{ schedule: [id: string]; open: [id: string]; close: [] }>();
const { t } = useI18n();
</script>

<template>
  <aside
    class="flex w-64 shrink-0 flex-col border-l border-base-300 bg-base-100"
    :aria-label="t('view-timeline.unscheduled')"
    data-testid="timeline-unscheduled"
  >
    <header class="flex items-center gap-2 px-3 py-2">
      <h3 class="font-semibold">{{ t('view-timeline.unscheduled') }}</h3>
      <span class="text-xs opacity-50">{{ tasks.length }}</span>
      <OvIconButton size="xs" class="ml-auto" :label="t('view-timeline.closeUnscheduled')" @click="emit('close')"
        ><OvIcon name="close"
      /></OvIconButton>
    </header>
    <ul class="flex min-h-0 flex-1 flex-col overflow-y-auto px-2 pb-3">
      <li v-for="task in tasks" :key="task.id" class="group flex items-center gap-1 rounded-md px-1 py-0.5 hover:bg-base-200">
        <OvButton variant="bare" class="min-w-0 flex-1 truncate text-left text-sm" @click="emit('open', task.id)">{{
          task.name || t('view-timeline.untitled')
        }}</OvButton>
        <OvButton
          size="xs"
          variant="ghost"
          class="opacity-60 group-hover:opacity-100 focus:opacity-100"
          :aria-label="t('view-timeline.scheduleTask', { name: task.name })"
          @click="emit('schedule', task.id)"
        >
          {{ t('view-timeline.schedule') }}
        </OvButton>
      </li>
      <li v-if="!tasks.length" class="px-1 text-sm opacity-60">{{ t('view-timeline.noUnscheduled') }}</li>
    </ul>
  </aside>
</template>
