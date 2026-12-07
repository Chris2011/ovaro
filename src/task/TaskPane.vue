<script setup lang="ts">
import { useEventListener } from '@vueuse/core';
import { computed, nextTick, shallowRef, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { byOrder } from '@/shared/contributions';
import { OvAvatar, OvButton, OvCheck, OvIcon, OvIconButton, OvInlineText, OvMarkdown, OvPopover } from '@/shared/ui';
import { taskSections } from '@/shell/slots';
import { ancestors, taskProjects } from '@/workspace/queries';
import { taskNumber } from '@/workspace/taskRefs';
import type { Task } from '@/workspace/types';
import { useWorkspaceStore } from '@/workspace/workspaceStore';
import ActivityFeed from './ActivityFeed.vue';
import AssigneePicker from './AssigneePicker.vue';
import DuePicker from './DuePicker.vue';
import FieldEditor from './FieldEditor.vue';
import MentionTextarea from './MentionTextarea.vue';
import SubtaskList from './SubtaskList.vue';
import TagPicker from './TagPicker.vue';
import TaskDependencies from './TaskDependencies.vue';
import TaskMentions from './TaskMentions.vue';
import TaskProjects from './TaskProjects.vue';
import { paneFullscreen } from './taskPaneCommands';

/**
 * The task details: toolbar, name, fields (assignee, dates, projects, dependencies, custom fields, tags),
 * description, plugin sections, subtasks, activity, comment box and collaborators.
 */
const { task } = defineProps<{ task: Task }>();
const { t } = useI18n();
const { run } = useServices();
const store = useWorkspaceStore();
const root = useTemplateRef<HTMLElement>('root');

const parents = computed(() => ancestors(store.ws, task));
const fields = computed(() => {
  const ids = new Set(taskProjects(store.ws, task).flatMap((p) => p.customFieldIds));
  for (const id of Object.keys(task.values)) {
    ids.add(id);
  }
  return [...ids].map((id) => store.ws.customFields[id]).filter((f) => !!f);
});
const followers = computed(() => task.followerIds.map((id) => store.ws.users[id]).filter((u) => !!u));
const following = computed(() => task.followerIds.includes(store.ws.meId));
const sections = computed(() => byOrder(taskSections));
const liked = computed(() => task.likes.includes(store.ws.meId));

const editingNotes = shallowRef(false);
const notes = shallowRef(task.notes);
watch(
  () => task.id,
  () => {
    editingNotes.value = false;
    notes.value = task.notes;
  },
);
async function saveNotes() {
  editingNotes.value = false;
  if (notes.value !== task.notes) {
    await run('task.update', { id: task.id, notes: notes.value });
  }
}
function editNotes() {
  notes.value = task.notes;
  editingNotes.value = true;
  void nextTick(() => root.value?.querySelector<HTMLTextAreaElement>('[data-field="description"] textarea')?.focus());
}

const comment = shallowRef('');
async function postComment() {
  if (!comment.value.trim()) {
    return;
  }
  const r = await run('comment.add', { targetType: 'task', targetId: task.id, text: comment.value });
  if (r.ok) {
    comment.value = '';
  }
}

const more = shallowRef(false);
async function act(command: string, params: Record<string, unknown> = {}) {
  more.value = false;
  await run(command, { id: task.id, ...params });
}
function printTask() {
  more.value = false;
  window.print();
}
async function remove() {
  more.value = false;
  await run('task.delete', { id: task.id });
  await run('task.close');
}

// Tab+A, Tab+D … from taskPaneCommands: focus that field.
useEventListener(window, 'ovaro:focus-field', (e: Event) => {
  const field = (e as CustomEvent<string>).detail;
  if (field === 'description') {
    editNotes();
    return;
  }
  const el = root.value?.querySelector<HTMLElement>(`[data-field="${field}"]`);
  const target = el?.matches('button, textarea, input') ? el : el?.querySelector<HTMLElement>('button, textarea, input');
  target?.focus();
  if (target instanceof HTMLButtonElement) {
    target.click();
  }
});
</script>

<template>
  <article ref="root" class="flex h-full flex-col" :aria-label="task.name || t('task.untitled')" data-testid="task-pane">
    <div class="flex items-center gap-1 border-b border-base-300 px-3 py-2">
      <OvButton
        v-if="task.type !== 'approval'"
        size="sm"
        :variant="task.completed ? 'success' : 'outline'"
        data-testid="pane-complete"
        @click="run('task.complete', { id: task.id })"
      >
        <OvIcon name="check" />{{ task.completed ? t('task.completed') : t('task.markComplete') }}
      </OvButton>
      <template v-else>
        <OvButton
          size="sm"
          :variant="task.approvalStatus === 'approved' ? 'success' : 'outline'"
          @click="run('task.update', { id: task.id, approvalStatus: 'approved' })"
        >
          <OvIcon name="check" />{{ t('approval.approve') }}
        </OvButton>
        <OvButton
          size="sm"
          :variant="task.approvalStatus === 'changes_requested' ? 'primary' : 'outline'"
          @click="run('task.update', { id: task.id, approvalStatus: 'changes_requested' })"
        >
          {{ t('approval.requestChanges') }}
        </OvButton>
        <OvButton
          size="sm"
          :variant="task.approvalStatus === 'rejected' ? 'error' : 'outline'"
          @click="run('task.update', { id: task.id, approvalStatus: 'rejected' })"
        >
          {{ t('approval.reject') }}
        </OvButton>
      </template>
      <div class="ml-auto flex items-center">
        <OvIconButton
          size="sm"
          :label="liked ? t('task.unlike') : t('task.like')"
          :class="liked ? 'text-primary' : ''"
          @click="run('task.like', { id: task.id })"
        >
          <OvIcon name="like" />
        </OvIconButton>
        <span v-if="task.likes.length" class="mr-1 text-xs opacity-60">{{ task.likes.length }}</span>
        <OvIconButton size="sm" :label="t('task.addSubtask')" @click="run('task.create', { name: '', parentId: task.id })"
          ><OvIcon name="tree"
        /></OvIconButton>
        <OvIconButton size="sm" :label="t('commands.copyLink')" @click="run('task.copyLink')"><OvIcon name="link" /></OvIconButton>
        <OvIconButton
          size="sm"
          :label="paneFullscreen ? t('task.exitFullscreen') : t('task.fullscreen')"
          @click="run('task.toggleFullscreen')"
        >
          <OvIcon :name="paneFullscreen ? 'minimize' : 'maximize'" />
        </OvIconButton>
        <OvPopover v-model:open="more" :width="230" align="end" :label="t('task.more')">
          <template #trigger="{ toggle }">
            <OvIconButton size="sm" :label="t('task.more')" data-testid="task-more" @click="toggle"><OvIcon name="more" /></OvIconButton>
          </template>
          <div role="menu" class="flex flex-col">
            <OvButton
              variant="bare"
              role="menuitem"
              class="flex items-center gap-2 rounded-md px-3 py-1.5 text-left hover:bg-base-200"
              @click="act('task.duplicate')"
              ><OvIcon name="copy" />{{ t('task.duplicate') }}</OvButton
            >
            <OvButton
              v-if="task.type !== 'milestone'"
              variant="bare"
              role="menuitem"
              class="flex items-center gap-2 rounded-md px-3 py-1.5 text-left hover:bg-base-200"
              @click="act('task.update', { type: 'milestone' })"
            >
              <OvIcon name="milestone" />{{ t('task.toMilestone') }}
            </OvButton>
            <OvButton
              v-if="task.type !== 'approval'"
              variant="bare"
              role="menuitem"
              class="flex items-center gap-2 rounded-md px-3 py-1.5 text-left hover:bg-base-200"
              @click="act('task.update', { type: 'approval' })"
            >
              <OvIcon name="approval" />{{ t('task.toApproval') }}
            </OvButton>
            <OvButton
              v-if="task.type !== 'task'"
              variant="bare"
              role="menuitem"
              class="flex items-center gap-2 rounded-md px-3 py-1.5 text-left hover:bg-base-200"
              @click="act('task.update', { type: 'task' })"
            >
              <OvIcon name="check-circle" />{{ t('task.toTask') }}
            </OvButton>
            <OvButton
              variant="bare"
              role="menuitem"
              class="flex items-center gap-2 rounded-md px-3 py-1.5 text-left hover:bg-base-200"
              @click="printTask"
              ><OvIcon name="print" />{{ t('task.print') }}</OvButton
            >
            <OvButton
              variant="bare"
              role="menuitem"
              class="flex items-center gap-2 rounded-md px-3 py-1.5 text-left text-error hover:bg-base-200"
              data-testid="task-delete"
              @click="remove"
            >
              <OvIcon name="delete" />{{ t('task.delete') }}
            </OvButton>
          </div>
        </OvPopover>
        <OvIconButton size="sm" :label="t('task.close')" data-testid="pane-close" @click="run('task.close')"
          ><OvIcon name="close"
        /></OvIconButton>
      </div>
    </div>

    <div class="flex-1 overflow-y-auto px-5 py-4">
      <p
        v-if="task.completed && task.type !== 'approval'"
        class="mb-3 flex items-center gap-2 rounded-md bg-success/10 px-3 py-2 text-sm text-success"
      >
        <OvIcon name="check-circle" />{{ t('task.completedBanner') }}
      </p>
      <p v-if="task.type === 'approval'" class="mb-3 flex items-center gap-2 rounded-md bg-info/10 px-3 py-2 text-sm">
        <OvIcon name="approval" />{{ t(`approval.status.${task.approvalStatus ?? 'pending'}`) }}
      </p>
      <nav v-if="parents.length" class="mb-1 flex flex-wrap items-center gap-1 text-xs opacity-70" :aria-label="t('task.parents')">
        <template v-for="p in parents" :key="p.id">
          <OvButton variant="bare" class="hover:underline" @click="run('task.open', { id: p.id })">{{
            p.name || t('task.untitled')
          }}</OvButton>
          <OvIcon name="next" :size="12" />
        </template>
      </nav>
      <div class="flex items-start gap-2">
        <OvCheck
          v-if="task.type === 'milestone'"
          :model-value="task.completed"
          shape="milestone"
          size="lg"
          class="mt-2"
          :label="t('task.markComplete')"
          @update:model-value="run('task.complete', { id: task.id })"
        />
        <span v-if="task.number" class="mt-2.5 shrink-0 font-mono text-sm opacity-50" data-testid="pane-number">{{
          taskNumber(task)
        }}</span>
        <OvInlineText
          class="flex-1"
          size="xl"
          :value="task.name"
          :label="t('task.name')"
          :placeholder="t('task.namePlaceholder')"
          data-testid="pane-name"
          @commit="(name) => run('task.update', { id: task.id, name })"
        />
      </div>

      <dl class="mt-4 grid grid-cols-[8rem_1fr] items-center gap-x-3 gap-y-2 text-sm">
        <dt class="opacity-60">{{ t('task.assignee') }}</dt>
        <dd><AssigneePicker :assignee-id="task.assigneeId" @pick="(assigneeId) => run('task.update', { id: task.id, assigneeId })" /></dd>
        <dt class="opacity-60">{{ t('task.dueDate') }}</dt>
        <dd>
          <DuePicker
            :due="task.dueOn"
            :start="task.startOn"
            :time="task.dueTime"
            :recurrence="task.recurrence"
            :completed="task.completed"
            @change="(c) => run('task.update', { id: task.id, ...c })"
          />
        </dd>
        <template v-if="!task.parentId || task.memberships.length">
          <dt class="self-start pt-1 opacity-60">{{ t('task.projects') }}</dt>
          <dd><TaskProjects :task="task" /></dd>
        </template>
        <dt class="self-start pt-1 opacity-60">{{ t('task.dependencies') }}</dt>
        <dd><TaskDependencies :task="task" /></dd>
        <template v-for="field in fields" :key="field.id">
          <dt class="truncate opacity-60" :title="field.name">{{ field.name }}</dt>
          <dd><FieldEditor :task="task" :field="field" /></dd>
        </template>
        <dt class="opacity-60">{{ t('task.tags') }}</dt>
        <dd><TagPicker :task="task" /></dd>
      </dl>

      <section class="mt-5" data-field="description">
        <h3 class="mb-1 text-sm font-semibold">{{ t('task.description') }}</h3>
        <MentionTextarea
          v-if="editingNotes"
          v-model="notes"
          :rows="4"
          :label="t('task.description')"
          :placeholder="t('task.descriptionPlaceholder')"
          @blur="saveNotes"
          @submit="saveNotes"
        />
        <OvButton
          v-else
          variant="bare"
          class="block min-h-12 w-full rounded-md p-1.5 text-left hover:bg-base-200"
          data-testid="pane-description"
          @click="editNotes"
        >
          <OvMarkdown v-if="task.notes" :text="task.notes" class="text-sm" />
          <span v-else class="text-sm opacity-50">{{ t('task.descriptionPlaceholder') }}</span>
        </OvButton>
      </section>

      <component :is="s.component" v-for="s in sections" :key="s.id" v-bind="s.props" :task="task" class="mt-5" />

      <TaskMentions :task="task" class="mt-5" />
      <SubtaskList :task="task" class="mt-5" />
      <ActivityFeed :target="{ type: 'task', id: task.id }" class="mt-6" />
    </div>

    <footer class="border-t border-base-300 bg-base-200/50 py-3 pr-28 pl-5">
      <div class="flex gap-2" data-field="comment">
        <OvAvatar :name="store.ws.users[store.ws.meId]?.name" :color="store.ws.users[store.ws.meId]?.color" size="md" />
        <div class="flex-1">
          <MentionTextarea
            v-model="comment"
            :rows="2"
            :label="t('task.comment')"
            :placeholder="t('task.commentPlaceholder')"
            data-testid="comment-input"
            @submit="postComment"
          />
          <div class="mt-1 flex justify-end">
            <OvButton size="sm" variant="primary" :disabled="!comment.trim()" data-testid="comment-send" @click="postComment">{{
              t('task.send')
            }}</OvButton>
          </div>
        </div>
      </div>
      <div class="mt-2 flex items-center gap-2 text-xs">
        <span class="opacity-60">{{ t('task.collaborators') }}</span>
        <span class="flex -space-x-1">
          <OvAvatar v-for="u in followers" :key="u.id" :name="u.name" :color="u.color" size="xs" class="ring-2 ring-base-200" />
        </span>
        <OvButton
          variant="bare"
          class="ml-auto flex items-center gap-1 rounded px-2 py-0.5 hover:bg-base-300"
          @click="run('task.follow', { id: task.id })"
        >
          <OvIcon name="bell" :size="13" />{{ following ? t('task.leave') : t('task.join') }}
        </OvButton>
      </div>
    </footer>
  </article>
</template>
