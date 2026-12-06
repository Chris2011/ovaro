<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { dates, queries, type Task, type Workspace } from '@/plugin-api';
import { OvAvatar, OvButton, OvIcon } from '@/shared/ui';
import { duration } from './gantt';

/** The table part of one Gantt row: name (indented subtask tree), assignee, start, due, duration and progress. */
const { ws, task, depth, expanded } = defineProps<{ ws: Workspace; task: Task; depth: number; expanded: boolean }>();
const emit = defineEmits<{ toggle: []; open: [] }>();
const { t, locale } = useI18n();

const assignee = computed(() => (task.assigneeId ? ws.users[task.assigneeId] : undefined));
const subtasks = computed(() => task.subtaskIds.map((id) => ws.tasks[id]).filter((s): s is Task => !!s));
const percent = computed(() => (subtasks.value.length ? queries.progress(subtasks.value).percent : task.completed ? 100 : 0));
const days = computed(() => duration(task));
const short = (iso?: string) => (iso ? dates.fromIsoDate(iso).toLocaleDateString(locale.value, { day: 'numeric', month: 'short' }) : '–');
</script>

<template>
  <div class="flex min-w-0 items-center gap-1 pr-2" :style="{ paddingLeft: `${4 + depth * 18}px` }">
    <OvButton
      v-if="subtasks.length"
      variant="bare"
      class="shrink-0 rounded opacity-60 hover:bg-base-300 print:hidden"
      :aria-label="expanded ? t('view-gantt.collapseSubtasks') : t('view-gantt.expandSubtasks')"
      :aria-expanded="expanded"
      @click="emit('toggle')"
    >
      <OvIcon name="down" :size="14" class="transition-transform duration-200" :class="!expanded && '-rotate-90'" />
    </OvButton>
    <span v-else class="w-3.5 shrink-0" />
    <OvButton
      variant="bare"
      class="flex min-w-0 items-center gap-1.5 text-left text-sm hover:underline"
      :class="{ 'line-through opacity-60': task.completed }"
      @click="emit('open')"
    >
      <OvIcon v-if="task.type === 'milestone'" name="milestone" :size="12" class="shrink-0" />
      <span class="truncate">{{ task.name || t('view-gantt.untitled') }}</span>
    </OvButton>
  </div>
  <div class="flex min-w-0 items-center gap-1.5 border-l border-base-200 px-2 text-xs">
    <OvAvatar :name="assignee?.name" :color="assignee?.color" size="xs" />
    <span class="truncate">{{ assignee?.name ?? '' }}</span>
  </div>
  <div class="border-l border-base-200 px-2 text-xs">{{ short(task.startOn) }}</div>
  <div class="border-l border-base-200 px-2 text-xs">{{ short(task.dueOn) }}</div>
  <div class="border-l border-base-200 px-2 text-right text-xs tabular-nums">{{ days ?? '–' }}</div>
  <div class="border-l border-base-200 px-2 text-right text-xs tabular-nums">{{ percent }} %</div>
</template>
