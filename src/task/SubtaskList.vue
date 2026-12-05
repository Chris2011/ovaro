<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { OvButton, OvCheck, OvIcon, OvIconButton, OvInlineText } from '@/shared/ui';
import { outsideParent, subtaskSpan } from '@/workspace/queries';
import type { Task } from '@/workspace/types';
import { useWorkspaceStore } from '@/workspace/workspaceStore';
import AssigneePicker from './AssigneePicker.vue';
import DuePicker from './DuePicker.vue';

/**
 * Subtasks of a task on all levels, indented per level: complete, rename, assign, date, open; Enter in a name adds
 * the next one below on the same level. A subtask dated outside its parent shows a warning; one click sets the
 * parent's dates from its subtasks.
 */
const { task } = defineProps<{ task: Task }>();
const { t } = useI18n();
const { run } = useServices();
const store = useWorkspaceStore();
const list = useTemplateRef<HTMLElement>('list');
const draft = shallowRef('');

const subtasks = computed(() => task.subtaskIds.map((id) => store.ws.tasks[id]).filter((s) => !!s));
const done = computed(() => subtasks.value.filter((s) => s.completed).length);
/** All levels below the task, depth first, with their level (1 = direct subtask). */
const rows = computed(() => {
  const out: { task: Task; level: number }[] = [];
  const walk = (parent: Task, level: number) => {
    for (const id of parent.subtaskIds) {
      const sub = store.ws.tasks[id];
      if (sub) {
        out.push({ task: sub, level });
        walk(sub, level + 1);
      }
    }
  };
  walk(task, 1);
  return out;
});
const hasDates = computed(() => !!subtaskSpan(store.ws, task));
/** Pixels per level. */
const INDENT = 24;

async function addAfter(after: Task) {
  const r = await run<string>('task.create', { name: '', parentId: after.parentId ?? task.id, afterId: after.id });
  if (r.ok) {
    await nextTick();
    list.value?.querySelector<HTMLInputElement>(`[data-subtask="${r.value}"] input`)?.focus();
  }
}
/** Pasted lines become subtasks after `after` (one undo step); without `after` the draft line comes first. */
async function addLines(names: string[], after?: Task) {
  if (after) {
    await run('task.createMany', { names, parentId: after.parentId ?? task.id, afterId: after.id });
    return;
  }
  await run('task.createMany', { names: [draft.value.trim(), ...names].filter(Boolean), parentId: task.id });
  draft.value = '';
}
async function addDraft() {
  if (draft.value.trim()) {
    await run('task.create', { name: draft.value.trim(), parentId: task.id });
    draft.value = '';
  }
}
</script>

<template>
  <section class="flex flex-col gap-1" data-field="subtasks" :aria-label="t('task.subtasks')">
    <h3 class="flex items-center gap-2 text-sm font-semibold">
      {{ t('task.subtasks') }}
      <span v-if="subtasks.length" class="text-xs font-normal opacity-60">{{ done }}/{{ subtasks.length }}</span>
      <OvButton
        v-if="hasDates"
        size="xs"
        variant="ghost"
        class="ml-auto font-normal"
        :data-tip="t('task.rollupDatesHint')"
        data-testid="rollup-dates"
        @click="run('task.rollupDates', { id: task.id })"
      >
        <OvIcon name="calendar" :size="14" />{{ t('task.rollupDates') }}
      </OvButton>
    </h3>
    <ul ref="list" class="flex flex-col">
      <li
        v-for="{ task: s, level } in rows"
        :key="s.id"
        :data-subtask="s.id"
        :data-level="level"
        class="group relative flex items-center gap-2 border-b border-base-200 py-1"
        :style="{ paddingLeft: `${(level - 1) * INDENT}px` }"
      >
        <span
          v-for="l in level - 1"
          :key="l"
          aria-hidden="true"
          class="absolute inset-y-0 border-l border-base-300"
          :style="{ left: `${7 + (l - 1) * INDENT}px` }"
        />
        <OvCheck
          :model-value="s.completed"
          size="sm"
          :label="t('task.markComplete')"
          @update:model-value="run('task.complete', { id: s.id })"
        />
        <OvInlineText
          class="flex-1"
          :value="s.name"
          :strike="s.completed"
          :label="t('task.subtaskName')"
          :placeholder="t('task.subtaskPlaceholder')"
          @commit="(name) => run('task.update', { id: s.id, name })"
          @enter="addAfter(s)"
          @lines="(lines: string[]) => addLines(lines, s)"
        />
        <OvIcon
          v-if="outsideParent(store.ws, s)"
          name="flag"
          :size="14"
          class="shrink-0 text-warning"
          :label="t('task.outsideParent')"
          data-testid="outside-parent"
        />
        <DuePicker
          compact
          :due="s.dueOn"
          :start="s.startOn"
          :completed="s.completed"
          :with-recurrence="false"
          @change="(c) => run('task.update', { id: s.id, ...c })"
        />
        <AssigneePicker compact :assignee-id="s.assigneeId" @pick="(assigneeId) => run('task.update', { id: s.id, assigneeId })" />
        <OvIconButton
          size="xs"
          class="opacity-0 group-hover:opacity-100 focus:opacity-100"
          :label="t('task.openSubtask')"
          @click="run('task.open', { id: s.id })"
        >
          <OvIcon name="next" />
        </OvIconButton>
      </li>
    </ul>
    <div class="flex items-center gap-2">
      <OvIcon name="add" :size="14" class="opacity-60" />
      <OvInlineText
        :value="draft"
        :label="t('task.addSubtask')"
        :placeholder="t('task.addSubtask')"
        data-testid="add-subtask"
        @commit="(v) => (draft = v)"
        @enter="addDraft"
        @lines="(lines: string[]) => addLines(lines)"
      />
    </div>
  </section>
</template>
