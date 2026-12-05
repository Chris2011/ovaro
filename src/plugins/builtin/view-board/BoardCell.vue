<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { CustomField, PluginContext, Task } from '@/plugin-api';
import { OvButton, OvIcon } from '@/shared/ui';
import BoardCard from './BoardCard.vue';

/**
 * The cards of one column (in one swimlane): drop line, cards that start a drag, and "Add task". `dropBefore` places
 * the drop line: a card id, null for the end, undefined for none.
 */
const { ctx, tasks, fields, dropBefore, addTestId } = defineProps<{
  ctx: PluginContext;
  tasks: Task[];
  fields: CustomField[];
  dropBefore?: string | null;
  addTestId?: string;
}>();
const emit = defineEmits<{ drag: [id: string]; over: [e: DragEvent, beforeId: string | null]; add: [] }>();
const { t } = useI18n();
</script>

<template>
  <div class="flex min-h-12 flex-col gap-2 p-2">
    <template v-for="task in tasks" :key="task.id">
      <div v-if="dropBefore === task.id" class="h-1 rounded bg-primary" aria-hidden="true" />
      <BoardCard
        :ctx="ctx"
        :task="task"
        :fields="fields"
        :data-card="task.id"
        draggable="true"
        @dragstart="emit('drag', task.id)"
        @dragover.stop="emit('over', $event, task.id)"
      />
    </template>
    <div v-if="dropBefore === null" class="h-1 rounded bg-primary" aria-hidden="true" />
    <OvButton
      variant="bare"
      class="flex items-center gap-1 rounded-md px-2 py-1.5 text-sm opacity-60 hover:bg-base-300 hover:opacity-100"
      :data-testid="addTestId"
      @click="emit('add')"
    >
      <OvIcon name="add" />{{ t('view-board.addCard') }}
    </OvButton>
  </div>
</template>
