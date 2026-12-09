<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  AddFieldPopover,
  AssigneePicker,
  DuePicker,
  ProjectPicker,
  queries,
  type PluginContext,
  type Project,
  type Story,
  type Task,
  type Workspace,
} from '@/plugin-api';
import { markdownToText, OvButton, OvEmpty, OvIcon, OvIconButton, OvInlineText } from '@/shared/ui';
import ListRow from './ListRow.vue';
import { SectionCount, useViewConfig, ViewToolbar } from '@/plugin-api';

/**
 * The List view of a project or My tasks. Rows are grouped (sections by default), filtered and sorted by the saved
 * view config; Enter in a name adds a task below, rows can be dragged between sections, and selected rows get the
 * bulk bar.
 */
const { ctx, project } = defineProps<{ ctx: PluginContext; project: Project }>();
const { t } = useI18n();
const root = useTemplateRef<HTMLElement>('root');
const ws = computed(() => ctx.workspace.get() as Workspace);
const mine = computed(() => project.kind === 'my-tasks');
const { config, update } = useViewConfig(ctx, () => project, 'list', {
  groupBy: 'section',
  sortBy: 'manual',
  filter: { completion: 'incomplete' },
});
const search = shallowRef('');
const collapsed = shallowRef(new Set<string>());
const selected = shallowRef(new Set<string>());
const lastSelected = shallowRef<string>();

const fields = computed(() =>
  project.customFieldIds.map((id) => ws.value.customFields[id]).filter((f) => !!f && !config.value.hiddenFields?.includes(f.id)),
);
const hidden = computed(() => config.value.hiddenFields ?? []);
const columns = computed(() => [
  { id: 'assignee', label: t('view-list.assignee') },
  { id: 'due', label: t('view-list.due') },
  ...project.customFieldIds.map((id) => ({ id, label: ws.value.customFields[id]?.name ?? '' })),
  { id: 'tags', label: t('view-list.tags') },
]);
const gridCols = computed(() =>
  [
    'minmax(320px,1fr)',
    ...(hidden.value.includes('assignee') ? [] : ['170px']),
    ...(hidden.value.includes('due') ? [] : ['130px']),
    ...fields.value.map(() => '150px'),
    ...(mine.value ? ['180px'] : []),
    ...(hidden.value.includes('tags') ? [] : ['160px']),
    // "+" adds a field (projects only)
    ...(mine.value ? [] : ['44px']),
  ].join(' '),
);
const groups = computed(() =>
  queries
    .groupTasks(ws.value, project, { ...config.value, filter: { ...config.value.filter, text: search.value || undefined } })
    .map((g) => ({
      ...g,
      editable: !!g.sectionId,
    })),
);
const canDrag = computed(() => (config.value.groupBy ?? 'section') === 'section' && (config.value.sortBy ?? 'manual') === 'manual');
const hidesCompleted = computed(() => (config.value.filter?.completion ?? 'incomplete') === 'incomplete');
/** Asks first: deleting a section moves its tasks to another section (undo brings it back). */
async function deleteSection(id: string, name: string) {
  const n = ws.value.sections[id]?.taskIds.length ?? 0;
  if (window.confirm(t('view-list.confirmDeleteSection', { name, n }, n))) {
    await run('section.delete', { id });
  }
}
/** Shows the completed tasks the filter hides. */
const showDone = () => update({ filter: { ...config.value.filter, completion: 'all' } });
const total = computed(() => groups.value.reduce((n, g) => n + g.tasks.length, 0));

/** Comments per task and the latest one, gathered once for the whole list instead of once per row. */
const comments = computed(() => {
  const byTask = new Map<string, { n: number; last: Story }>();
  for (const s of Object.values(ws.value.stories)) {
    if (s.kind === 'comment' && s.target.type === 'task') {
      const c = byTask.get(s.target.id);
      byTask.set(s.target.id, { n: (c?.n ?? 0) + 1, last: c && c.last.createdAt > s.createdAt ? c.last : s });
    }
  }
  return byTask;
});
/** "Ada: Looks good …" – the latest comment as a short preview. */
function commentPreview(id: string): string {
  const last = comments.value.get(id)?.last;
  if (!last) {
    return '';
  }
  const text = markdownToText(last.text);
  return `${ws.value.users[last.authorId]?.name ?? '?'}: ${text.length > 140 ? `${text.slice(0, 140)}…` : text}`;
}

/** A row and, when expanded, its subtasks below it; `number` is the row's position ("2.1"). */
function rowsOf(task: Task, number: string, depth = 0): { task: Task; depth: number; number: string }[] {
  const rows = [{ task, depth, number }];
  if (isExpanded(task.id)) {
    task.subtaskIds.forEach((id, i) => {
      const sub = ws.value.tasks[id];
      if (sub) {
        rows.push(...rowsOf(sub, `${number}.${i + 1}`, depth + 1));
      }
    });
  }
  return rows;
}

const run = (id: string, params?: unknown) => ctx.commands.execute(id, params);
const flip = (set: Set<string>, id: string) => {
  const next = new Set(set);
  if (next.has(id)) {
    next.delete(id);
  } else {
    next.add(id);
  }
  return next;
};
const toggleCollapsed = (id: string) => (collapsed.value = flip(collapsed.value, id));
/** Subtasks shown under every row (saved in the view) or under none; `flipped` holds the rows toggled against that. */
const allOpen = computed(() => !!(config.value.options as { subtasksOpen?: boolean } | undefined)?.subtasksOpen);
const flipped = shallowRef(new Set<string>());
const isExpanded = (id: string) => allOpen.value !== flipped.value.has(id);
const toggleExpanded = (id: string) => (flipped.value = flip(flipped.value, id));
function setAllOpen(open: boolean) {
  flipped.value = new Set();
  update({ options: { ...config.value.options, subtasksOpen: open } });
}

async function focusName(taskId: string) {
  await nextTick();
  root.value?.querySelector<HTMLInputElement>(`[data-task="${taskId}"] input`)?.focus();
}
async function addTask(sectionId?: string, afterId?: string, parentId?: string) {
  const sid = sectionId ?? groups.value.find((g) => g.sectionId)?.sectionId ?? project.sectionIds[0];
  const r = await run(
    'task.create',
    parentId ? { name: '', parentId, afterId } : { name: '', sectionId: sid, afterId, top: !afterId && !sectionId },
  );
  if (r.ok) {
    await focusName(r.value as string);
  }
}
async function addBelow(task: Task, sectionId?: string) {
  if (task.parentId) {
    await addTask(undefined, task.id, task.parentId);
  } else {
    await addTask(sectionId, task.id);
  }
}
/** Pasted lines become tasks below the row, in their order (one undo step). */
async function addLines(task: Task, sectionId: string | undefined, names: string[]) {
  await run(
    'task.createMany',
    task.parentId ? { names, parentId: task.parentId, afterId: task.id } : { names, sectionId, afterId: task.id },
  );
}
/** A milestone at the top of the first section, name ready to type. */
async function addMilestone() {
  const r = await run('task.create', {
    name: '',
    type: 'milestone',
    sectionId: groups.value.find((g) => g.sectionId)?.sectionId,
    top: true,
  });
  if (r.ok) {
    await focusName(r.value as string);
  }
}
async function addSection() {
  const r = await run('section.create', { projectId: project.id, name: t('view-list.newSection') });
  if (r.ok) {
    await nextTick();
    root.value?.querySelector<HTMLInputElement>(`[data-section="${r.value as string}"] input`)?.focus();
  }
}

function select(task: Task, e: MouseEvent) {
  const next = new Set(selected.value);
  if (e.shiftKey && lastSelected.value) {
    const flat = groups.value.flatMap((g) => g.tasks.map((x) => x.id));
    const [a, b] = [flat.indexOf(lastSelected.value), flat.indexOf(task.id)].sort((x, y) => x - y);
    flat.slice(a, b + 1).forEach((id) => next.add(id));
  } else if (next.has(task.id)) {
    next.delete(task.id);
  } else {
    next.add(task.id);
  }
  lastSelected.value = task.id;
  selected.value = next;
}
async function bulk(changes: Record<string, unknown>) {
  await run('task.bulkUpdate', { ids: [...selected.value], changes });
}
/** Moves the selected tasks out of this project (from My tasks: out of all their projects) into another one. */
async function moveTo(projectId: string) {
  const r = await run('task.moveToProject', { ids: [...selected.value], projectId, fromProjectId: mine.value ? undefined : project.id });
  if (r.ok) {
    selected.value = new Set();
  }
}
async function bulkDelete() {
  const r = await run('task.askDelete', { ids: [...selected.value] });
  if (r.ok && r.value) {
    selected.value = new Set();
  }
}

// Drag and drop (manual order, grouped by section only): between rows moves a task there, onto the middle of a row
// makes it a subtask of that row. The dragged task or section also travels in the drag data, so a List of another
// project (the split view) can take it: it moves into that project.
const TASK = 'application/x-ovaro-task';
const SECTION = 'application/x-ovaro-section';
type Dragged = { id: string; projectId: string };
const dragging = shallowRef<string>();
const dropAt = shallowRef<{ sectionId?: string; index?: number; parentId?: string; nextTo?: string; after?: boolean }>();
function startDrag(e: DragEvent, kind: typeof TASK | typeof SECTION, id: string) {
  if (kind === TASK) {
    dragging.value = id;
  } else {
    const section = (e.target as HTMLElement).closest('section');
    if (section) {
      e.dataTransfer?.setDragImage(section, 16, 16);
    }
  }
  e.dataTransfer?.setData(kind, JSON.stringify({ id, projectId: project.id } satisfies Dragged));
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move';
  }
}
const dragged = (e: DragEvent, kind: string) => {
  const data = e.dataTransfer?.getData(kind);
  return data ? (JSON.parse(data) as Dragged) : undefined;
};
function onDragOver(e: DragEvent, sectionId: string | undefined, index: number, target?: Task) {
  const types = e.dataTransfer?.types ?? [];
  if (types.includes(SECTION)) {
    // a section goes before or after the section it is over (the rows leave it to the section)
    if (!target && sectionId && !mine.value) {
      e.preventDefault();
      const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
      dropAt.value = { nextTo: sectionId, after: e.clientY > box.top + box.height / 2 };
    }
    return;
  }
  // a task from another List (another pane) – not into My tasks, and not as a subtask
  const foreign = !dragging.value;
  if (foreign && (!types.includes(TASK) || mine.value)) {
    return;
  }
  let at = index;
  if (target) {
    // the row's own handler decides; the section's (end of the section) must not override it
    e.stopPropagation();
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const y = (e.clientY - box.top) / box.height;
    if (!foreign && target.id !== dragging.value && y > 0.25 && y < 0.75) {
      e.preventDefault();
      dropAt.value = { parentId: target.id };
      return;
    }
    at = y >= 0.75 ? index + 1 : index;
  }
  if (sectionId) {
    e.preventDefault();
    dropAt.value = { sectionId, index: at };
  }
}
async function onDrop(e: DragEvent) {
  const at = dropAt.value;
  const movedSection = dragged(e, SECTION);
  const other = dragged(e, TASK);
  const id = dragging.value ?? other?.id;
  dragging.value = undefined;
  dropAt.value = undefined;
  if (movedSection && at?.nextTo) {
    const ids = project.sectionIds;
    const to = ids.indexOf(at.nextTo) + (at.after ? 1 : 0);
    const from = ids.indexOf(movedSection.id);
    await run('section.moveToProject', { id: movedSection.id, projectId: project.id, index: from >= 0 && from < to ? to - 1 : to });
    return;
  }
  if (!id || !at) {
    return;
  }
  if (other && at.sectionId && !ws.value.tasks[id]?.memberships.some((m) => m.projectId === project.id)) {
    await run('task.moveToProject', {
      ids: [id],
      projectId: project.id,
      sectionId: at.sectionId,
      fromProjectId: other.projectId,
      index: at.index,
    });
    return;
  }
  if (at.parentId) {
    const r = await run('task.setParent', { id, parentId: at.parentId });
    if (r.ok && !isExpanded(at.parentId)) {
      toggleExpanded(at.parentId);
    }
    return;
  }
  if (at.sectionId) {
    if (ws.value.tasks[id]?.parentId) {
      await run('task.setParent', { id, parentId: '' });
    }
    const section = ws.value.sections[at.sectionId];
    const from = section?.taskIds.indexOf(id) ?? -1;
    const index = at.index ?? section?.taskIds.length;
    await run('task.move', { id, sectionId: at.sectionId, index: index !== undefined && from >= 0 && from < index ? index - 1 : index });
  }
}
</script>

<template>
  <div
    ref="root"
    class="flex flex-col pb-24"
    :style="{ '--list-cols': gridCols }"
    @dragend="((dragging = undefined), (dropAt = undefined))"
    @dragleave="(e: DragEvent) => !root?.contains(e.relatedTarget as Node) && (dropAt = undefined)"
  >
    <ViewToolbar
      v-model:search="search"
      :ctx="ctx"
      :project="project"
      :config="config"
      :columns="columns"
      :add-menu="project.kind === 'project'"
      @change="update"
      @add="addTask()"
      @add-section="addSection"
      @add-milestone="addMilestone"
    >
      <OvButton size="sm" variant="ghost" data-testid="list-subtasks-all" @click="setAllOpen(!allOpen)">
        <OvIcon :name="allOpen ? 'minimize' : 'maximize'" />{{ allOpen ? t('view-list.collapseSubtasks') : t('view-list.expandSubtasks') }}
      </OvButton>
    </ViewToolbar>

    <div
      v-if="selected.size"
      class="sticky top-0 z-10 mx-6 mb-2 flex flex-wrap items-center gap-2 rounded-box bg-neutral px-3 py-2 text-sm text-neutral-content"
      data-testid="bulk-bar"
    >
      <span class="font-medium">{{ t('view-list.selected', { n: selected.size }) }}</span>
      <OvButton size="xs" variant="ghost" @click="bulk({ completed: true })"><OvIcon name="check" />{{ t('view-list.complete') }}</OvButton>
      <AssigneePicker compact :label="t('view-list.assignAll')" @pick="(assigneeId: string | null) => bulk({ assigneeId })" />
      <DuePicker compact :with-recurrence="false" @change="(c: Record<string, unknown>) => bulk(c)" />
      <ProjectPicker :label="t('view-list.moveTo')" :exclude="mine ? [] : [project.id]" @pick="moveTo">
        <template #trigger="{ toggle }">
          <OvButton size="xs" variant="ghost" data-testid="bulk-move" @click.stop="toggle"
            ><OvIcon name="project" />{{ t('view-list.moveTo') }}</OvButton
          >
        </template>
      </ProjectPicker>
      <OvButton size="xs" variant="ghost" @click="bulkDelete"><OvIcon name="delete" />{{ t('view-list.delete') }}</OvButton>
      <OvIconButton size="xs" class="ml-auto" :label="t('view-list.clearSelection')" @click="selected = new Set()"
        ><OvIcon name="close"
      /></OvIconButton>
    </div>

    <div role="grid" class="mx-6 min-w-max border-t border-base-300" :aria-label="t('views.list')">
      <div
        role="row"
        class="sticky top-0 z-[5] grid h-8 items-center border-b border-base-300 bg-base-100 text-xs text-base-content/70"
        :style="{ gridTemplateColumns: 'var(--list-cols)' }"
      >
        <div role="columnheader" class="pl-9">{{ t('view-list.taskName') }}</div>
        <div v-if="!hidden.includes('assignee')" role="columnheader" class="border-l border-base-200 px-2">
          {{ t('view-list.assignee') }}
        </div>
        <div v-if="!hidden.includes('due')" role="columnheader" class="border-l border-base-200 px-2">{{ t('view-list.due') }}</div>
        <div v-for="f in fields" :key="f.id" role="columnheader" class="truncate border-l border-base-200 px-2">{{ f.name }}</div>
        <div v-if="mine" role="columnheader" class="border-l border-base-200 px-2">{{ t('view-list.projects') }}</div>
        <div v-if="!hidden.includes('tags')" role="columnheader" class="border-l border-base-200 px-2">{{ t('view-list.tags') }}</div>
        <div v-if="!mine" role="columnheader" class="flex justify-center border-l border-base-200">
          <AddFieldPopover :project="project">
            <template #default="{ toggle }">
              <OvIconButton size="xs" :label="t('view-list.addField')" data-testid="list-add-field" @click.stop="toggle"
                ><OvIcon name="add"
              /></OvIconButton>
            </template>
          </AddFieldPopover>
        </div>
      </div>

      <section
        v-for="group in groups"
        :key="group.key"
        :data-section="group.sectionId"
        :class="{
          'border-t-2 border-primary': dropAt?.nextTo === group.sectionId && !dropAt?.after,
          'border-b-2 border-primary': dropAt?.nextTo === group.sectionId && dropAt?.after,
        }"
        @dragover="onDragOver($event, group.sectionId, group.tasks.length)"
        @drop.prevent="onDrop"
      >
        <div
          class="group/section flex items-center gap-1 pt-4 pb-1"
          :class="{ 'opacity-50': dropAt?.sectionId === group.sectionId && dropAt?.index === group.tasks.length }"
        >
          <span
            v-if="canDrag && group.sectionId && !mine"
            draggable="true"
            class="cursor-grab opacity-0 group-hover/section:opacity-40"
            data-testid="section-drag"
            @dragstart="startDrag($event, SECTION, group.sectionId)"
          >
            <OvIcon name="grip" :size="14" :label="t('view-list.dragSection')" />
          </span>
          <OvButton
            variant="bare"
            class="rounded hover:bg-base-200"
            :aria-expanded="!collapsed.has(group.key)"
            :aria-label="t('view-list.toggleSection')"
            @click="toggleCollapsed(group.key)"
          >
            <OvIcon name="down" class="transition-transform duration-200" :class="collapsed.has(group.key) && '-rotate-90'" />
          </OvButton>
          <SectionCount :count="group.tasks.length" :hidden-done="group.hiddenDone" @show-done="showDone" />
          <OvInlineText
            v-if="group.editable && !group.label.startsWith('myTasks.')"
            class="max-w-md font-semibold"
            size="lg"
            :value="t(group.label)"
            :label="t('view-list.sectionName')"
            @commit="(name) => run('section.update', { id: group.sectionId, name })"
          />
          <h3 v-else class="px-1.5 text-lg font-semibold">{{ t(group.label) }}</h3>
          <OvIconButton
            v-if="group.sectionId"
            size="xs"
            class="opacity-0 group-hover/section:opacity-100 focus:opacity-100"
            :label="t('view-list.addTaskHere')"
            @click="addTask(group.sectionId)"
          >
            <OvIcon name="add" />
          </OvIconButton>
          <OvIconButton
            v-if="group.sectionId && !mine && project.sectionIds.length > 1"
            size="xs"
            class="opacity-0 group-hover/section:opacity-100 focus:opacity-100"
            :label="t('view-list.deleteSection')"
            @click="deleteSection(group.sectionId, t(group.label))"
          >
            <OvIcon name="delete" />
          </OvIconButton>
        </div>
        <template v-if="!collapsed.has(group.key)">
          <template v-for="(task, index) in group.tasks" :key="task.id">
            <div v-if="dropAt?.sectionId === group.sectionId && dropAt?.index === index" class="h-0.5 bg-primary" aria-hidden="true" />
            <ListRow
              v-for="row in rowsOf(task, String(index + 1))"
              :key="row.task.id"
              :ctx="ctx"
              :task="row.task"
              :depth="row.depth"
              :number="row.number"
              :comments="comments.get(row.task.id)?.n ?? 0"
              :last-comment="commentPreview(row.task.id)"
              :fields="fields"
              :hidden="hidden"
              :show-projects="mine"
              :selected="selected.has(row.task.id)"
              :expanded="isExpanded(row.task.id)"
              :draggable="canDrag"
              :drop-into="dropAt?.parentId === row.task.id"
              :leave-on-complete="hidesCompleted"
              @dragstart="(e: DragEvent) => startDrag(e, TASK, row.task.id)"
              @dragover="onDragOver($event, group.sectionId, index, row.task)"
              @enter="addBelow(row.task, group.sectionId)"
              @lines="(lines: string[]) => addLines(row.task, group.sectionId, lines)"
              @select="(e: MouseEvent) => select(row.task, e)"
              @expand="toggleExpanded(row.task.id)"
            />
          </template>
          <OvButton
            v-if="group.sectionId"
            variant="bare"
            class="flex w-full items-center gap-2 py-1.5 pl-9 text-left text-sm opacity-50 hover:bg-base-200/60 hover:opacity-100"
            @click="addTask(group.sectionId, group.tasks.at(-1)?.id)"
          >
            {{ t('view-list.addTask') }}…
          </OvButton>
        </template>
      </section>
      <OvButton
        v-if="(config.groupBy ?? 'section') === 'section'"
        variant="bare"
        class="mt-4 flex items-center gap-2 rounded px-2 py-1.5 text-sm opacity-60 hover:bg-base-200 hover:opacity-100"
        data-testid="add-section"
        @click="addSection"
      >
        <OvIcon name="add" />{{ t('view-list.addSection') }}
      </OvButton>
    </div>
    <OvEmpty
      v-if="!total && !mine && (config.filter?.completion ?? 'incomplete') === 'incomplete' && !search"
      icon="check-circle"
      :title="t('view-list.emptyTitle')"
      :text="t('view-list.emptyText')"
    />
    <p v-if="mine && !total" class="mx-6 mt-6 text-sm opacity-60">{{ t('view-list.myTasksEmpty') }}</p>
  </div>
</template>
