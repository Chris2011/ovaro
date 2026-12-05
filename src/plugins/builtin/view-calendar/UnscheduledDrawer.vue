<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { Task } from '@/plugin-api';
import { OvButton, OvIcon, OvIconButton } from '@/shared/ui';

/** Side drawer with the tasks that have no due date; drag one onto a day to schedule it. */
const { tasks, chipClass } = defineProps<{ tasks: Task[]; chipClass: (task: Task) => string }>();
const emit = defineEmits<{ drag: [id: string]; open: [id: string]; close: [] }>();
const { t } = useI18n();
</script>

<template>
  <aside
    class="flex w-64 shrink-0 flex-col border-l border-base-300 bg-base-100"
    :aria-label="t('view-calendar.unscheduled')"
    data-testid="calendar-unscheduled"
  >
    <header class="flex items-center gap-2 px-3 py-2">
      <h3 class="font-semibold">{{ t('view-calendar.unscheduled') }}</h3>
      <span class="text-xs opacity-50">{{ tasks.length }}</span>
      <OvIconButton size="xs" class="ml-auto" :label="t('view-calendar.closeUnscheduled')" @click="emit('close')"
        ><OvIcon name="close"
      /></OvIconButton>
    </header>
    <p class="px-3 pb-2 text-xs opacity-60">{{ t('view-calendar.unscheduledHint') }}</p>
    <div class="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 pb-3">
      <OvButton
        v-for="task in tasks"
        :key="task.id"
        variant="bare"
        class="truncate rounded-md px-2 py-1 text-left text-sm"
        :class="chipClass(task)"
        draggable="true"
        @dragstart="emit('drag', task.id)"
        @click="emit('open', task.id)"
      >
        {{ task.name || t('view-calendar.untitled') }}
      </OvButton>
      <p v-if="!tasks.length" class="text-sm opacity-60">{{ t('view-calendar.noUnscheduled') }}</p>
    </div>
  </aside>
</template>
