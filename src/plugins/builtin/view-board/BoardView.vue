<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { queries, useViewConfig, ViewToolbar, type PluginContext, type Project, type Workspace } from '@/plugin-api';
import { bgOf, OvButton, OvIcon, OvSelect, OvToggle } from '@/shared/ui';
import BoardCell from './BoardCell.vue';
import BoardColumnHeader from './BoardColumnHeader.vue';
import { lanesOf, type Lane } from './lanes';

/**
 * The Board view: one column per section, cards dragged between columns and into order, columns dragged into order,
 * a WIP limit and "Done" columns that complete their cards. Swimlanes (by assignee or an enum field) split every
 * column into bands; a card dropped into a band gets its person or option.
 */
const { ctx, project } = defineProps<{ ctx: PluginContext; project: Project }>();
const { t } = useI18n();
const root = useTemplateRef<HTMLElement>('root');
const ws = computed(() => ctx.workspace.get() as Workspace);
const { config, update } = useViewConfig(ctx, () => project, 'board', {
  groupBy: 'section',
  sortBy: 'manual',
  filter: { completion: 'all', completedSinceDays: 14 },
});
const search = shallowRef('');
const columns = computed(() =>
  queries.groupTasks(ws.value, project, {
    ...config.value,
    groupBy: 'section',
    filter: { ...config.value.filter, text: search.value || undefined },
  }),
);
const fields = computed(() =>
  project.customFieldIds.map((id) => ws.value.customFields[id]).filter((f) => !!f && !config.value.hiddenFields?.includes(f.id)),
);
const run = (id: string, params?: unknown) => ctx.commands.execute(id, params);
/** Shows the completed cards the filter hides. */
const showDone = () => update({ filter: { ...config.value.filter, completion: 'all' } });

interface Options {
  /** '' (none), `assignee` or `field:<id>` of an enum field. */
  lanes: string;
  hideEmptyLanes: boolean;
}
const options = computed<Options>(() => ({ lanes: '', hideEmptyLanes: false, ...(config.value.options as Partial<Options> | undefined) }));
const setOption = (patch: Partial<Options>) => update({ options: { ...config.value.options, ...patch } });
const laneOptions = computed(() => [
  { value: '', label: t('view-board.lanes.none') },
  { value: 'assignee', label: t('view-board.lanes.assignee') },
  ...project.customFieldIds
    .map((id) => ws.value.customFields[id])
    .filter((f) => f?.type === 'enum')
    .map((f) => ({ value: `field:${f!.id}`, label: t('view-board.lanes.byField', { name: f!.name }) })),
]);
const laneBy = computed({ get: () => options.value.lanes, set: (lanes: string) => setOption({ lanes }) });
const hideEmpty = computed({ get: () => options.value.hideEmptyLanes, set: (hideEmptyLanes: boolean) => setOption({ hideEmptyLanes }) });
const lanes = computed(() => (laneBy.value ? lanesOf(ws.value, laneBy.value, columns.value, hideEmpty.value) : undefined));
const closedLanes = shallowRef(new Set<string>());
function toggleLane(key: string) {
  const next = new Set(closedLanes.value);
  if (!next.delete(key)) {
    next.add(key);
  }
  closedLanes.value = next;
}

const drag = shallowRef<{ kind: 'task' | 'column'; id: string }>();
/** Where a dragged card would land: before `beforeId`, or at the end of the cell when null. */
const over = shallowRef<{ sectionId: string; lane: string; beforeId: string | null }>();
function cardOver(e: DragEvent, sectionId: string, lane: string, beforeId: string | null) {
  if (drag.value?.kind !== 'task') {
    return;
  }
  e.preventDefault();
  over.value = { sectionId, lane, beforeId };
}
const dropBefore = (sectionId: string, lane: string) =>
  drag.value?.kind === 'task' && over.value?.sectionId === sectionId && over.value.lane === lane ? over.value.beforeId : undefined;

async function drop(sectionId: string, columnIndex: number, lane?: Lane) {
  const d = drag.value;
  const at = over.value;
  drag.value = undefined;
  over.value = undefined;
  if (d?.kind === 'column') {
    await run('section.move', { id: d.id, index: columnIndex });
    return;
  }
  if (!d || !at) {
    return;
  }
  const ids = ws.value.sections[sectionId]?.taskIds ?? [];
  const cell = lane ? lane.cells.find((c) => c.sectionId === sectionId)?.tasks : columns.value[columnIndex]?.tasks;
  const last = cell?.filter((x) => x.id !== d.id).at(-1);
  const from = ids.indexOf(d.id);
  // into an empty cell of its own column: the card keeps its place
  let index = at.beforeId ? ids.indexOf(at.beforeId) : last ? ids.indexOf(last.id) + 1 : from >= 0 ? from : ids.length;
  if (from >= 0 && from < index) {
    index -= 1;
  }
  await run('task.move', { id: d.id, sectionId, index });
  if (lane) {
    await setLane(d.id, lane.value);
  }
}
/** Gives a task the person or option of a swimlane. */
async function setLane(id: string, value: string | null) {
  const task = ws.value.tasks[id];
  if (!task) {
    return;
  }
  if (laneBy.value === 'assignee' && (task.assigneeId ?? null) !== value) {
    await run('task.update', { id, assigneeId: value });
  } else if (laneBy.value.startsWith('field:') && (task.values[laneBy.value.slice(6)] ?? null) !== value) {
    await run('task.setField', { id, fieldId: laneBy.value.slice(6), value });
  }
}
async function addCard(sectionId: string, lane?: Lane, type?: 'milestone') {
  const fieldId = laneBy.value.startsWith('field:') ? laneBy.value.slice(6) : undefined;
  const r = await run('task.create', {
    name: '',
    sectionId,
    ...(type && { type }),
    ...(lane?.value && laneBy.value === 'assignee' && { assigneeId: lane.value }),
    ...(lane?.value && fieldId && { values: { [fieldId]: lane.value } }),
  });
  if (r.ok) {
    await nextTick();
    root.value?.querySelector<HTMLInputElement>(`[data-card="${r.value as string}"] input`)?.focus();
  }
}
async function addColumn() {
  await run('section.create', { projectId: project.id, name: t('view-board.newColumn') });
}
const laneCount = (lane: Lane) => lane.cells.reduce((n, c) => n + c.tasks.length, 0);
</script>

<template>
  <div ref="root" class="flex h-full flex-col">
    <ViewToolbar
      v-model:search="search"
      :ctx="ctx"
      :project="project"
      :config="config"
      :groupable="false"
      :columns="fields.map((f) => ({ id: f.id, label: f.name }))"
      @change="update"
      :add-menu="project.kind === 'project'"
      @add="addCard(project.sectionIds[0]!)"
      @add-section="addColumn"
      @add-milestone="addCard(project.sectionIds[0]!, undefined, 'milestone')"
    >
      <label class="flex items-center gap-1 text-sm">
        <OvIcon name="layers" class="opacity-60" />
        <OvSelect v-model="laneBy" size="sm" :options="laneOptions" :label="t('view-board.lanes.label')" data-testid="board-lanes" />
      </label>
      <OvToggle v-if="laneBy" v-model="hideEmpty" :label="t('view-board.lanes.hideEmpty')" data-testid="board-hide-empty" />
    </ViewToolbar>

    <div v-if="!lanes" class="flex min-h-0 flex-1 gap-3 overflow-x-auto px-6 pb-6" @dragend="((drag = undefined), (over = undefined))">
      <section
        v-for="(col, ci) in columns"
        :key="col.key"
        class="flex max-h-full w-72 shrink-0 flex-col rounded-box bg-base-200"
        :class="{ 'ring-2 ring-primary/40': drag?.kind === 'task' && over?.sectionId === col.sectionId }"
        :data-column="col.sectionId"
        data-testid="board-column"
        @dragover="(e) => (drag?.kind === 'column' ? e.preventDefault() : cardOver(e, col.sectionId!, '', null))"
        @drop.prevent="drop(col.sectionId!, ci)"
      >
        <BoardColumnHeader
          :ctx="ctx"
          :section-id="col.sectionId!"
          :label="col.label"
          :tasks="col.tasks"
          :hidden-done="col.hiddenDone"
          @show-done="showDone"
          @dragstart="drag = { kind: 'column', id: col.sectionId! }"
          @add="addCard(col.sectionId!)"
        />
        <BoardCell
          class="overflow-y-auto"
          :ctx="ctx"
          :tasks="col.tasks"
          :fields="fields"
          :drop-before="dropBefore(col.sectionId!, '')"
          :add-test-id="`board-add-${ci}`"
          @drag="(id) => (drag = { kind: 'task', id })"
          @over="(e, beforeId) => cardOver(e, col.sectionId!, '', beforeId)"
          @add="addCard(col.sectionId!)"
        />
      </section>
      <OvButton
        v-if="project.kind === 'project'"
        variant="bare"
        class="flex h-10 w-60 shrink-0 items-center gap-2 rounded-box px-3 text-sm opacity-60 hover:bg-base-200 hover:opacity-100"
        @click="addColumn"
      >
        <OvIcon name="add" />{{ t('view-board.addColumn') }}
      </OvButton>
    </div>

    <div v-else class="min-h-0 flex-1 overflow-auto px-6 pb-6" @dragend="((drag = undefined), (over = undefined))">
      <div class="grid w-max gap-x-3" :style="{ gridTemplateColumns: `repeat(${columns.length}, 18rem)` }">
        <BoardColumnHeader
          v-for="(col, ci) in columns"
          :key="col.key"
          class="sticky top-0 z-10 rounded-t-box bg-base-200 pb-2"
          :ctx="ctx"
          :section-id="col.sectionId!"
          :label="col.label"
          :tasks="col.tasks"
          :hidden-done="col.hiddenDone"
          @show-done="showDone"
          @dragstart="drag = { kind: 'column', id: col.sectionId! }"
          @dragover="(e: DragEvent) => drag?.kind === 'column' && e.preventDefault()"
          @drop.prevent="drop(col.sectionId!, ci)"
          @add="addCard(col.sectionId!)"
        />
        <template v-for="lane in lanes" :key="lane.key">
          <div class="col-span-full mt-3 flex" data-testid="board-lane">
            <OvButton
              variant="bare"
              class="sticky left-0 flex items-center gap-2 rounded px-1 py-1 text-sm font-semibold hover:bg-base-200"
              :aria-expanded="!closedLanes.has(lane.key)"
              @click="toggleLane(lane.key)"
            >
              <OvIcon name="down" :size="14" class="transition-transform duration-200" :class="closedLanes.has(lane.key) && '-rotate-90'" />
              <span v-if="lane.value" class="size-2.5 rounded-full" :class="bgOf(lane.color)" aria-hidden="true" />
              {{ lane.label || (laneBy === 'assignee' ? t('view-board.lanes.unassigned') : t('view-board.lanes.noValue')) }}
              <span class="text-xs font-normal opacity-50">{{ laneCount(lane) }}</span>
            </OvButton>
          </div>
          <template v-if="!closedLanes.has(lane.key)">
            <BoardCell
              v-for="(cell, ci) in lane.cells"
              :key="cell.sectionId"
              class="bg-base-200"
              :class="{ 'ring-2 ring-primary/40': drag?.kind === 'task' && over?.sectionId === cell.sectionId && over.lane === lane.key }"
              :ctx="ctx"
              :tasks="cell.tasks"
              :fields="fields"
              :drop-before="dropBefore(cell.sectionId, lane.key)"
              :data-column="cell.sectionId"
              :data-lane="lane.key"
              @drag="(id) => (drag = { kind: 'task', id })"
              @over="(e, beforeId) => cardOver(e, cell.sectionId, lane.key, beforeId)"
              @dragover="(e: DragEvent) => cardOver(e, cell.sectionId, lane.key, null)"
              @drop.prevent="drop(cell.sectionId, ci, lane)"
              @add="addCard(cell.sectionId, lane)"
            />
          </template>
        </template>
      </div>
    </div>
  </div>
</template>
