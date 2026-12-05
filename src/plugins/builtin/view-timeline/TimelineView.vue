<script setup lang="ts">
import { computed, nextTick, onMounted, shallowRef, useId, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  dates,
  queries,
  shiftPlan,
  ShiftDialog,
  useViewConfig,
  type Dated,
  type PluginContext,
  type Project,
  type Task,
  type Workspace,
} from '@/plugin-api';
import { bgOf, OvButton, OvIcon, OvInput, OvSegmentedControl, OvSelect } from '@/shared/ui';
import TimeAxis from './TimeAxis.vue';
import TimelineBar from './TimelineBar.vue';
import UnscheduledList from './UnscheduledList.vue';
import { arrowPath, axisRange, endOf, moveDates, PX_PER_DAY, startOf, ticks, UNITS, ZOOMS, type DragMode, type Zoom } from './timeline';

/**
 * The Timeline view of a project: task names grouped by section on the left, bars on a zoomable time axis on the
 * right, dependency arrows (red when a task starts before its blocker is due), a today line and a drawer with the
 * unscheduled tasks. Zoom and colouring live in the view config.
 */
const { ctx, project } = defineProps<{ ctx: PluginContext; project: Project }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const ROW = 36;
const NAME_W = 256;
const markerId = useId();

interface Options {
  zoom: Zoom;
  /** `project`, `assignee` or `field:<id>` of an enum field. */
  colorBy: string;
}
const DEFAULTS: Options = { zoom: 'weeks', colorBy: 'project' };
const { config, update } = useViewConfig(ctx, () => project, 'timeline', {});
const options = computed<Options>(() => ({ ...DEFAULTS, ...(config.value.options as Partial<Options> | undefined) }));
const zoom = computed({ get: () => options.value.zoom, set: (z: Zoom) => update({ options: { ...options.value, zoom: z } }) });
const colorBy = computed({ get: () => options.value.colorBy, set: (c: string) => update({ options: { ...options.value, colorBy: c } }) });
const ppd = computed(() => PX_PER_DAY[zoom.value]);

const today = dates.today();
const collapsed = shallowRef(new Set<string>());
const drawerOpen = shallowRef(false);
const linking = shallowRef<{ from: string; dx: number; dy: number }>();
const scroller = useTemplateRef<HTMLElement>('scroller');

/** Quick find: only tasks whose name contains it. */
const query = shallowRef('');
const found = (task: Task) => task.name.toLocaleLowerCase().includes(query.value.trim().toLocaleLowerCase());
const sections = computed(() =>
  queries
    .sectionsOf(ws.value, project)
    .map((section) => ({ section, tasks: queries.tasksOf(ws.value, section).filter((task) => startOf(task) && found(task)) }))
    .filter((s) => s.tasks.length || !query.value.trim()),
);
const unscheduled = computed(() => queries.projectTasks(ws.value, project.id).filter((task) => !startOf(task) && found(task)));
type Row = { kind: 'section'; id: string; name: string; count: number } | { kind: 'task'; task: Task };
const rows = computed<Row[]>(() =>
  sections.value.flatMap(({ section, tasks }) => [
    { kind: 'section' as const, id: section.id, name: section.name, count: tasks.length },
    ...(collapsed.value.has(section.id) ? [] : tasks.map((task) => ({ kind: 'task' as const, task }))),
  ]),
);
const rowOf = computed(() => new Map(rows.value.flatMap((row, i) => (row.kind === 'task' ? [[row.task.id, i] as const] : []))));

const range = computed(() =>
  axisRange(
    sections.value.flatMap((s) => s.tasks.flatMap((task) => [startOf(task)!, endOf(task)!])),
    today,
    zoom.value,
  ),
);
const chartWidth = computed(() => (dates.daysBetween(range.value.from, range.value.to) + 1) * ppd.value);
const xOf = (iso: string) => dates.daysBetween(range.value.from, iso) * ppd.value;
const widthOf = (task: Task) => (dates.daysBetween(startOf(task)!, endOf(task)!) + 1) * ppd.value;
const gridLines = computed(() => {
  let x = 0;
  return ticks(range.value.from, range.value.to, UNITS[zoom.value][1]).map((tick) => (x += tick.days * ppd.value));
});

const arrows = computed(() =>
  rows.value.flatMap((row) => {
    if (row.kind !== 'task') {
      return [];
    }
    const task = row.task;
    return task.dependencyIds.flatMap((blockerId) => {
      const blocker = ws.value.tasks[blockerId];
      const from = rowOf.value.get(blockerId);
      if (!blocker || from == null) {
        return [];
      }
      return [
        {
          key: `${blockerId}>${task.id}`,
          d: arrowPath(
            xOf(endOf(blocker)!) + ppd.value,
            from * ROW + ROW / 2,
            xOf(startOf(task)!),
            rowOf.value.get(task.id)! * ROW + ROW / 2,
          ),
          conflict: !!blocker.dueOn && startOf(task)! < blocker.dueOn,
        },
      ];
    });
  }),
);
const linkLine = computed(() => {
  const l = linking.value;
  const task = l && ws.value.tasks[l.from];
  if (!l || !task) {
    return undefined;
  }
  const x = xOf(startOf(task)!) + widthOf(task) + 10;
  const y = rowOf.value.get(l.from)! * ROW + ROW / 2;
  return { x1: x, y1: y, x2: x + l.dx, y2: y + l.dy };
});

const fields = computed(() => project.customFieldIds.map((id) => ws.value.customFields[id]).filter((f) => f?.type === 'enum'));
const colorOptions = computed(() => [
  { value: 'project', label: t('view-timeline.colorByProject') },
  { value: 'assignee', label: t('view-timeline.colorByAssignee') },
  ...fields.value.map((f) => ({ value: `field:${f!.id}`, label: f!.name })),
]);
function colorOf(task: Task): string {
  const by = options.value.colorBy;
  if (by === 'assignee') {
    return bgOf(task.assigneeId ? ws.value.users[task.assigneeId]?.color : 'cool-gray');
  }
  if (by.startsWith('field:')) {
    const field = ws.value.customFields[by.slice(6)];
    return bgOf(field?.options.find((o) => o.id === task.values[field.id])?.color);
  }
  return bgOf(project.color);
}

const run = (id: string, params: unknown) => ctx.commands.execute(id, params);
/** A date change that would move waiting tasks too; the shift dialog asks first. */
const shift = shallowRef<{ id: string } & Dated>();
async function change(task: Task, mode: DragMode, days: number) {
  const next = task.type === 'milestone' && mode !== 'move' ? undefined : moveDates(task, mode, days);
  if (next && Object.keys(shiftPlan(ws.value.tasks, task.id, next)).length > 1) {
    shift.value = { id: task.id, ...next };
  } else if (next) {
    await run('task.update', { id: task.id, ...next });
  }
}
async function link(sourceId: string, targetId: string) {
  const r = await run('task.addDependency', { id: targetId, blockedById: sourceId });
  if (!r.ok) {
    ctx.ui.toast({ kind: 'error', text: `errors.${r.error.code}`, params: r.error.params });
  }
}
const schedule = (id: string) => run('task.update', { id, startOn: today, dueOn: dates.addDays(today, 2) });
function toggle(sectionId: string) {
  const next = new Set(collapsed.value);
  if (!next.delete(sectionId)) {
    next.add(sectionId);
  }
  collapsed.value = next;
}
async function scrollToToday() {
  await nextTick();
  scroller.value?.scrollTo({ left: Math.max(0, xOf(today) - 160) });
}
onMounted(scrollToToday);
watch(zoom, scrollToToday);
</script>

<template>
  <div class="flex h-full flex-col">
    <div class="flex flex-wrap items-center gap-2 px-6 py-2">
      <OvInput
        v-model="query"
        type="search"
        size="sm"
        class="w-44"
        :placeholder="t('view-timeline.find')"
        :aria-label="t('view-timeline.find')"
        data-testid="timeline-find"
      />
      <OvButton size="sm" variant="outline" @click="scrollToToday">{{ t('view-timeline.today') }}</OvButton>
      <OvSegmentedControl
        v-model="zoom"
        :label="t('view-timeline.zoom')"
        :options="ZOOMS.map((z) => ({ value: z, label: t(`view-timeline.zooms.${z}`) }))"
        test-id-prefix="timeline-zoom"
      />
      <OvSelect v-model="colorBy" size="sm" :label="t('view-timeline.colorBy')" :options="colorOptions" />
      <OvButton
        size="sm"
        variant="ghost"
        class="ml-auto"
        :aria-expanded="drawerOpen"
        data-testid="timeline-unscheduled-toggle"
        @click="drawerOpen = !drawerOpen"
      >
        <OvIcon name="calendar" />{{ t('view-timeline.unscheduled') }} ({{ unscheduled.length }})
      </OvButton>
    </div>
    <div class="flex min-h-0 flex-1 border-t border-base-300">
      <div ref="scroller" class="min-w-0 flex-1 overflow-auto" role="region" :aria-label="t('views.timeline')">
        <div class="relative" :style="{ width: `${NAME_W + chartWidth}px` }">
          <div class="sticky top-0 z-20 flex border-b border-base-300 bg-base-100">
            <div
              class="sticky left-0 z-10 flex shrink-0 items-end border-r border-base-300 bg-base-100 px-3 pb-1 text-xs text-base-content/70"
              :style="{ width: `${NAME_W}px` }"
            >
              {{ t('view-timeline.taskName') }}
            </div>
            <TimeAxis :from="range.from" :to="range.to" :zoom="zoom" :px-per-day="ppd" />
          </div>
          <div class="relative">
            <div class="pointer-events-none absolute inset-y-0" :style="{ left: `${NAME_W}px` }" aria-hidden="true">
              <div v-for="x in gridLines" :key="x" class="absolute inset-y-0 border-l border-base-200" :style="{ left: `${x}px` }" />
            </div>
            <div
              v-for="row in rows"
              :key="row.kind === 'task' ? row.task.id : row.id"
              class="flex border-b border-base-200"
              :style="{ height: `${ROW}px` }"
            >
              <div
                class="sticky left-0 z-10 flex shrink-0 items-center gap-1 border-r border-base-300 bg-base-100 px-2"
                :style="{ width: `${NAME_W}px` }"
              >
                <template v-if="row.kind === 'section'">
                  <OvButton
                    variant="bare"
                    class="flex min-w-0 items-center gap-1 rounded px-1 font-semibold hover:bg-base-200"
                    :aria-expanded="!collapsed.has(row.id)"
                    @click="toggle(row.id)"
                  >
                    <OvIcon :name="collapsed.has(row.id) ? 'next' : 'down'" :size="14" />
                    <span class="truncate">{{ t(row.name) }}</span>
                  </OvButton>
                  <span class="text-xs opacity-50">{{ row.count }}</span>
                </template>
                <OvButton
                  v-else
                  variant="bare"
                  class="flex min-w-0 items-center gap-1.5 pl-5 text-left text-sm hover:underline"
                  :class="{ 'line-through opacity-60': row.task.completed }"
                  @click="ctx.ui.openTask(row.task.id)"
                >
                  <OvIcon v-if="row.task.type === 'milestone'" name="milestone" :size="12" class="shrink-0" />
                  <span class="truncate">{{ row.task.name || t('view-timeline.untitled') }}</span>
                </OvButton>
              </div>
              <div class="relative shrink-0" :class="{ 'bg-base-200/40': row.kind === 'section' }" :style="{ width: `${chartWidth}px` }">
                <TimelineBar
                  v-if="row.kind === 'task'"
                  :id="row.task.id"
                  :label="row.task.name"
                  :x="xOf(startOf(row.task)!)"
                  :width="widthOf(row.task)"
                  :px-per-day="ppd"
                  :milestone="row.task.type === 'milestone'"
                  :color-class="colorOf(row.task)"
                  :completed="row.task.completed"
                  @open="ctx.ui.openTask(row.task.id)"
                  @change="(mode, days) => change(row.task, mode, days)"
                  @link="(target) => link(row.task.id, target)"
                  @linking="(delta) => (linking = delta && { from: row.task.id, ...delta })"
                />
              </div>
            </div>
            <svg
              class="pointer-events-none absolute top-0 overflow-visible"
              :style="{ left: `${NAME_W}px` }"
              :width="chartWidth"
              :height="rows.length * ROW"
              aria-hidden="true"
            >
              <defs>
                <marker
                  :id="`${markerId}-ok`"
                  viewBox="0 0 8 8"
                  refX="7"
                  refY="4"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto"
                  class="text-base-content/50"
                >
                  <path d="M0,0 L8,4 L0,8 z" fill="currentColor" />
                </marker>
                <marker
                  :id="`${markerId}-bad`"
                  viewBox="0 0 8 8"
                  refX="7"
                  refY="4"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto"
                  class="text-error"
                >
                  <path d="M0,0 L8,4 L0,8 z" fill="currentColor" />
                </marker>
              </defs>
              <path
                v-for="a in arrows"
                :key="a.key"
                :d="a.d"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                :class="a.conflict ? 'text-error' : 'text-base-content/50'"
                :marker-end="`url(#${markerId}-${a.conflict ? 'bad' : 'ok'})`"
                :data-conflict="a.conflict || undefined"
              />
              <line
                v-if="linkLine"
                v-bind="linkLine"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-dasharray="4 3"
                class="text-primary"
              />
            </svg>
            <div
              class="pointer-events-none absolute inset-y-0 w-0.5 bg-error/70"
              :style="{ left: `${NAME_W + xOf(today) + ppd / 2}px` }"
              aria-hidden="true"
            />
          </div>
          <p v-if="!rows.length" class="sticky left-0 p-6 text-sm opacity-60">{{ t('view-timeline.empty') }}</p>
        </div>
      </div>
      <UnscheduledList
        v-if="drawerOpen"
        :tasks="unscheduled"
        @schedule="schedule"
        @open="(id) => ctx.ui.openTask(id)"
        @close="drawerOpen = false"
      />
    </div>
    <p class="px-6 py-1 text-xs opacity-60">{{ t('view-timeline.keyboardHint') }}</p>
    <ShiftDialog v-model="shift" />
  </div>
</template>
