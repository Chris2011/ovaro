<script setup lang="ts">
import { promiseTimeout, usePreferredReducedMotion } from '@vueuse/core';
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { AssigneePicker, DuePicker, FieldEditor, queries, type CustomField, type PluginContext, type Task } from '@/plugin-api';
import { OvButton, OvCheck, OvChip, OvColorDot, OvIcon, OvInlineText } from '@/shared/ui';

/** One task row of the List: check, name, counts, assignee, due date, custom fields, projects, tags. */
const {
  ctx,
  task,
  fields,
  showProjects,
  hidden,
  depth = 0,
  number = '',
  comments = 0,
  lastComment = '',
  selected = false,
  expanded = false,
  draggable = false,
  leaveOnComplete = false,
  dropInto = false,
} = defineProps<{
  ctx: PluginContext;
  task: Task;
  fields: CustomField[];
  showProjects: boolean;
  hidden: string[];
  depth?: number;
  /** Position in the group, "2.1" for the first subtask of the second row. */
  number?: string;
  comments?: number;
  /** The latest comment as a short preview, shown on hover over the comment count. */
  lastComment?: string;
  selected?: boolean;
  expanded?: boolean;
  draggable?: boolean;
  /** The list hides completed tasks: a completed row slides out before it goes. */
  leaveOnComplete?: boolean;
  /** A dragged task would become a subtask of this row. */
  dropInto?: boolean;
}>();
const emit = defineEmits<{ enter: []; lines: [lines: string[]]; select: [e: MouseEvent]; expand: []; dragstart: [e: DragEvent] }>();
const { t } = useI18n();

const ws = computed(() => ctx.workspace.get());
const projects = computed(() => queries.taskProjects(ws.value as never, task));
const blocked = computed(() => queries.openBlockers(ws.value as never, task).length > 0);
const tags = computed(() => task.tagIds.map((id) => ws.value.tags[id]).filter((x) => !!x));
const shape = computed(() => (task.type === 'milestone' ? 'milestone' : task.type === 'approval' ? 'approval' : 'task'));
const run = (id: string, params: unknown) => ctx.commands.execute(id, params);
const motion = usePreferredReducedMotion();
const leaving = shallowRef(false);
async function complete() {
  if (leaveOnComplete && !task.completed && motion.value !== 'reduce') {
    leaving.value = true;
    await promiseTimeout(320);
  }
  await run('task.complete', { id: task.id });
  leaving.value = false;
}
/** Pixels per subtask level. */
const INDENT = 28;
</script>

<template>
  <div
    role="row"
    class="group grid min-h-9 items-center border-b border-base-200 text-sm transition-[opacity,translate,background-color] duration-300 hover:bg-base-200/60 motion-safe:animate-[ov-fade-up_200ms_ease-out]"
    :class="[
      selected || dropInto ? 'bg-primary/10' : '',
      dropInto && 'outline-2 -outline-offset-2 outline-primary',
      leaving && 'translate-x-8 bg-success/15 opacity-0',
    ]"
    :style="{ gridTemplateColumns: 'var(--list-cols)' }"
    :draggable="draggable"
    :data-task="task.id"
    data-testid="list-row"
    @dragstart="emit('dragstart', $event)"
  >
    <div role="gridcell" class="relative flex min-w-0 items-center gap-1.5 pr-2" :style="{ paddingLeft: `${8 + depth * INDENT}px` }">
      <span
        v-for="level in depth"
        :key="level"
        aria-hidden="true"
        class="absolute inset-y-0 border-l border-base-300"
        :style="{ left: `${15 + (level - 1) * INDENT}px` }"
      />
      <OvIcon
        v-if="draggable"
        name="grip"
        :size="14"
        class="shrink-0 cursor-grab opacity-0 group-hover:opacity-40"
        :label="t('view-list.drag')"
      />
      <OvButton
        v-if="task.subtaskIds.length"
        variant="bare"
        class="shrink-0 rounded opacity-60 hover:bg-base-300"
        :aria-label="expanded ? t('view-list.collapseSubtasks') : t('view-list.expandSubtasks')"
        :aria-expanded="expanded"
        @click.stop="emit('expand')"
      >
        <OvIcon name="down" :size="14" class="transition-transform duration-200" :class="!expanded && '-rotate-90'" />
      </OvButton>
      <span v-else class="w-3.5 shrink-0" />
      <span
        v-if="number"
        class="min-w-5 shrink-0 text-right text-xs tabular-nums opacity-50"
        :data-tip="t('view-list.rowNumber')"
        data-testid="row-number"
        >{{ number }}</span
      >
      <OvCheck :model-value="task.completed" :shape="shape" :label="t('view-list.markComplete')" @update:model-value="complete" />
      <OvInlineText
        class="min-w-0 flex-1"
        :value="task.name"
        :strike="task.completed"
        :label="t('view-list.taskName')"
        :placeholder="t('view-list.taskNamePlaceholder')"
        @commit="(name) => run('task.update', { id: task.id, name })"
        @enter="emit('enter')"
        @lines="(lines: string[]) => emit('lines', lines)"
      />
      <OvIcon v-if="blocked" name="ban" :size="13" class="shrink-0 text-warning" :label="t('view-list.blocked')" />
      <span
        v-if="task.subtaskIds.length"
        class="flex shrink-0 items-center gap-0.5 text-xs opacity-60"
        :data-tip="t('view-list.subtaskCount', task.subtaskIds.length)"
        ><OvIcon name="tree" :size="12" />{{ task.subtaskIds.length }}</span
      >
      <OvButton
        v-if="comments"
        variant="bare"
        class="flex shrink-0 items-center gap-0.5 rounded px-1 text-xs opacity-60 hover:bg-base-300 hover:opacity-100"
        :data-tip="`${t('view-list.showComments', comments)}\n${lastComment}`"
        :aria-label="t('view-list.showComments', comments)"
        data-testid="row-comments"
        @click.stop="ctx.ui.openTask(task.id)"
        ><OvIcon name="comment" :size="12" />{{ comments }}</OvButton
      >
      <span
        v-if="task.likes.length"
        class="flex shrink-0 items-center gap-0.5 text-xs opacity-60"
        :data-tip="t('view-list.likeCount', task.likes.length)"
        ><OvIcon name="like" :size="12" />{{ task.likes.length }}</span
      >
      <OvButton
        variant="bare"
        class="flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-xs opacity-0 group-hover:opacity-70 hover:bg-base-300 focus:opacity-100"
        :data-testid="`open-${task.id}`"
        @click.stop="ctx.ui.openTask(task.id)"
      >
        {{ t('view-list.details') }}<OvIcon name="next" :size="12" />
      </OvButton>
      <OvButton
        variant="bare"
        class="size-4 shrink-0 rounded border opacity-0 group-hover:opacity-60"
        :class="selected ? 'border-primary bg-primary opacity-100!' : 'border-base-content/40'"
        :aria-label="t('view-list.select')"
        :aria-pressed="selected"
        @click.stop="emit('select', $event)"
      />
    </div>
    <div v-if="!hidden.includes('assignee')" role="gridcell" class="min-w-0 border-l border-base-200 px-1">
      <AssigneePicker
        :assignee-id="task.assigneeId"
        @pick="(assigneeId: string | null) => run('task.update', { id: task.id, assigneeId })"
      />
    </div>
    <div v-if="!hidden.includes('due')" role="gridcell" class="min-w-0 border-l border-base-200 px-1">
      <DuePicker
        compact
        :due="task.dueOn"
        :start="task.startOn"
        :time="task.dueTime"
        :recurrence="task.recurrence"
        :completed="task.completed"
        @change="(c: object) => run('task.update', { id: task.id, ...c })"
      />
    </div>
    <div v-for="f in fields" :key="f.id" role="gridcell" class="min-w-0 border-l border-base-200 px-1">
      <FieldEditor :task="task" :field="f" compact />
    </div>
    <div v-if="showProjects" role="gridcell" class="flex min-w-0 items-center gap-1 overflow-hidden border-l border-base-200 px-2">
      <span v-for="p in projects" :key="p.id" class="flex items-center gap-1 truncate text-xs"
        ><OvColorDot :color="p.color" size="xs" />{{ p.name }}</span
      >
    </div>
    <div
      v-if="!hidden.includes('tags')"
      role="gridcell"
      class="flex min-w-0 items-center gap-1 overflow-hidden border-l border-base-200 px-2"
    >
      <OvChip v-for="tag in tags" :key="tag.id" :color="tag.color">{{ tag.name }}</OvChip>
    </div>
  </div>
</template>
