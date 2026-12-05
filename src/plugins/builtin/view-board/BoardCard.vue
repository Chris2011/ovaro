<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  AssigneePicker,
  DuePicker,
  FieldEditor,
  queries,
  type CustomField,
  type PluginContext,
  type Task,
  type Workspace,
} from '@/plugin-api';
import { OvButton, OvCheck, OvChip, OvIcon, OvInlineText } from '@/shared/ui';

/** A card on the board: cover image, check, name, field chips, tags, counts, assignee and due date. */
const { ctx, task, fields } = defineProps<{ ctx: PluginContext; task: Task; fields: CustomField[] }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const comments = computed(
  () => Object.values(ws.value.stories).filter((s) => s.kind === 'comment' && s.target.type === 'task' && s.target.id === task.id).length,
);
const done = computed(() => task.subtaskIds.filter((id) => ws.value.tasks[id]?.completed).length);
const tags = computed(() => task.tagIds.map((id) => ws.value.tags[id]).filter((x) => !!x));
const blocked = computed(() => queries.openBlockers(ws.value, task).length > 0);
const cover = computed(() =>
  Object.values(ws.value.attachments).find(
    (a) => a.target.type === 'task' && a.target.id === task.id && a.mime.startsWith('image/') && a.url,
  ),
);
const valued = computed(() => fields.filter((f) => task.values[f.id] != null));
const shape = computed(() => (task.type === 'milestone' ? 'milestone' : task.type === 'approval' ? 'approval' : 'task'));
const run = (id: string, params?: unknown) => ctx.commands.execute(id, params);
</script>

<template>
  <article
    class="group cursor-pointer rounded-lg border border-base-300 bg-base-100 p-2.5 shadow-xs transition hover:-translate-y-px hover:border-primary/40 hover:shadow-sm motion-safe:animate-[ov-fade-up_200ms_ease-out]"
    :class="{ 'opacity-60': task.completed }"
    data-testid="board-card"
    @click="ctx.ui.openTask(task.id)"
  >
    <img v-if="cover" :src="cover.url" alt="" class="-mx-2.5 -mt-2.5 mb-2 h-28 w-[calc(100%+1.25rem)] rounded-t-lg object-cover" />
    <div class="flex items-start gap-2">
      <OvCheck
        :model-value="task.completed"
        :shape="shape"
        size="sm"
        class="mt-1"
        :label="t('view-board.markComplete')"
        @update:model-value="run('task.complete', { id: task.id })"
      />
      <OvInlineText
        class="flex-1"
        :value="task.name"
        :strike="task.completed"
        :label="t('view-board.cardName')"
        :placeholder="t('view-board.cardPlaceholder')"
        @click.stop
        @commit="(name) => run('task.update', { id: task.id, name })"
      />
    </div>
    <div v-if="valued.length || tags.length" class="mt-2 flex flex-wrap gap-1" @click.stop>
      <FieldEditor v-for="f in valued" :key="f.id" :task="task" :field="f" compact class="w-auto!" />
      <OvChip v-for="tag in tags" :key="tag.id" :color="tag.color">{{ tag.name }}</OvChip>
    </div>
    <div class="mt-2 flex items-center gap-2" @click.stop>
      <AssigneePicker
        compact
        :assignee-id="task.assigneeId"
        @pick="(assigneeId: string | null) => run('task.update', { id: task.id, assigneeId })"
      />
      <DuePicker
        compact
        :due="task.dueOn"
        :start="task.startOn"
        :completed="task.completed"
        :recurrence="task.recurrence"
        @change="(c: object) => run('task.update', { id: task.id, ...c })"
      />
      <span class="ml-auto flex items-center gap-2 text-xs opacity-60">
        <OvIcon v-if="blocked" name="ban" :size="12" class="text-warning" />
        <span v-if="task.subtaskIds.length" class="flex items-center gap-0.5"
          ><OvIcon name="tree" :size="12" />{{ done }}/{{ task.subtaskIds.length }}</span
        >
        <span v-if="comments" class="flex items-center gap-0.5"><OvIcon name="comment" :size="12" />{{ comments }}</span>
        <OvButton
          variant="bare"
          class="flex items-center gap-0.5"
          :class="task.likes.includes(ws.meId) ? 'text-primary' : ''"
          :aria-label="t('view-board.like')"
          @click="run('task.like', { id: task.id })"
        >
          <OvIcon name="like" :size="12" />{{ task.likes.length || '' }}
        </OvButton>
      </span>
    </div>
  </article>
</template>
