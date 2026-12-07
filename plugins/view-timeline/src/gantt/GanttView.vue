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
import { bgOf, OvButton, OvIcon, OvInput, OvSegmentedControl, OvToggle } from '@/shared/ui';
import TimeAxis from '../TimeAxis.vue';
import GanttBar from './GanttBar.vue';
import GanttCells from './GanttCells.vue';
import { arrowPath, axisRange, PX_PER_DAY, ticks, UNITS, ZOOMS, type Zoom } from '../timeline';
import { criticalPath, endOf, moveDates, startOf, type DragMode } from './gantt';

/**
 * The Gantt view of a project: a table (subtask tree, assignee, dates, duration, progress) next to bars on a time
 * axis. Moving a task later shifts the tasks waiting for it (one undo step); the critical path and the latest
 * baseline can be shown; Print prints the chart.
 */
const { ctx, project } = defineProps<{ ctx: PluginContext; project: Project }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const ROW = 40;
const COLUMNS = [240, 130, 76, 76, 56, 64];
const TABLE_W = COLUMNS.reduce((a, b) => a + b, 0);
const markerId = useId();

const { config, update } = useViewConfig(ctx, () => project, 'gantt', {});
const zoom = computed({
  get: () => ((config.value.options as { zoom?: Zoom } | undefined)?.zoom ?? 'weeks') as Zoom,
  set: (z: Zoom) => update({ options: { ...config.value.options, zoom: z } }),
});
const ppd = computed(() => PX_PER_DAY[zoom.value]);
const showCritical = shallowRef(false);
const showBaseline = shallowRef(false);
const collapsed = shallowRef(new Set<string>());
const linking = shallowRef<{ from: string; dx: number; dy: number }>();
const scroller = useTemplateRef<HTMLElement>('scroller');
const today = dates.today();

/** Quick find: only tasks whose name (or a subtask's name) contains it; they show expanded. */
const query = shallowRef('');
const needle = computed(() => query.value.trim().toLocaleLowerCase());
const subtasksOf = (task: Task) => task.subtaskIds.map((id) => ws.value.tasks[id]).filter((s): s is Task => !!s);
const hits = (task: Task): boolean => task.name.toLocaleLowerCase().includes(needle.value) || subtasksOf(task).some(hits);

type Row = { kind: 'section'; id: string; name: string } | { kind: 'task'; task: Task; depth: number };
const rows = computed<Row[]>(() => {
  const out: Row[] = [];
  const walk = (task: Task, depth: number) => {
    out.push({ kind: 'task', task, depth });
    if (needle.value || !collapsed.value.has(task.id)) {
      subtasksOf(task)
        .filter((s) => !needle.value || hits(s))
        .forEach((s) => walk(s, depth + 1));
    }
  };
  for (const section of queries.sectionsOf(ws.value, project)) {
    const tasks = queries.tasksOf(ws.value, section).filter((task) => !needle.value || hits(task));
    if (!needle.value || tasks.length) {
      out.push({ kind: 'section', id: section.id, name: section.name });
      tasks.forEach((task) => walk(task, 0));
    }
  }
  return out;
});
const rowOf = computed(() => new Map(rows.value.flatMap((row, i) => (row.kind === 'task' ? [[row.task.id, i] as const] : []))));
const allTasks = computed(() => queries.projectTasksDeep(ws.value, project.id));
const critical = computed(() => (showCritical.value ? criticalPath(allTasks.value) : new Set<string>()));
const baseline = computed(() => (showBaseline.value ? project.baselines.at(-1) : undefined));

const range = computed(() =>
  axisRange(
    [
      ...allTasks.value.flatMap((task) => [startOf(task), endOf(task)]),
      ...Object.values(baseline.value?.dates ?? {}).flatMap((d) => [d.startOn, d.dueOn]),
    ].filter((d): d is string => !!d),
    today,
    zoom.value,
  ),
);
const chartWidth = computed(() => (dates.daysBetween(range.value.from, range.value.to) + 1) * ppd.value);
const xOf = (iso: string) => dates.daysBetween(range.value.from, iso) * ppd.value;
const widthOf = (d: { startOn?: string; dueOn?: string }) => (dates.daysBetween(startOf(d)!, endOf(d)!) + 1) * ppd.value;
const gridLines = computed(() => {
  let x = 0;
  return ticks(range.value.from, range.value.to, UNITS[zoom.value][1]).map((tick) => (x += tick.days * ppd.value));
});
const ghostOf = (task: Task) => {
  const d = baseline.value?.dates[task.id];
  return d && startOf(d) ? { left: `${xOf(startOf(d)!)}px`, width: `${widthOf(d)}px` } : undefined;
};

const arrows = computed(() =>
  rows.value.flatMap((row) => {
    if (row.kind !== 'task' || !startOf(row.task)) {
      return [];
    }
    const task = row.task;
    return task.dependencyIds.flatMap((blockerId) => {
      const blocker = ws.value.tasks[blockerId];
      const from = rowOf.value.get(blockerId);
      if (!blocker || from == null || !endOf(blocker)) {
        return [];
      }
      const bad = (!!blocker.dueOn && startOf(task)! < blocker.dueOn) || (critical.value.has(task.id) && critical.value.has(blockerId));
      return [
        {
          key: `${blockerId}>${task.id}`,
          bad,
          d: arrowPath(
            xOf(endOf(blocker)!) + ppd.value,
            from * ROW + ROW / 2,
            xOf(startOf(task)!),
            rowOf.value.get(task.id)! * ROW + ROW / 2,
          ),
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
const colorOf = (task: Task) => bgOf(task.assigneeId ? ws.value.users[task.assigneeId]?.color : project.color);

const run = (id: string, params: unknown) => ctx.commands.execute(id, params);
async function runOrToast(id: string, params: unknown) {
  const r = await run(id, params);
  if (!r.ok) {
    ctx.ui.toast({ kind: 'error', text: `errors.${r.error.code}`, params: r.error.params });
  }
  return r.ok;
}
/** A date change that would move waiting tasks too; the shift dialog asks first. */
const shift = shallowRef<{ id: string } & Dated>();
async function change(task: Task, mode: DragMode, days: number) {
  const next = task.type === 'milestone' && mode !== 'move' ? undefined : moveDates(task, mode, days);
  if (next && Object.keys(shiftPlan(ws.value.tasks, task.id, next)).length > 1) {
    shift.value = { id: task.id, ...next };
  } else if (next) {
    await runOrToast('task.update', { id: task.id, ...next });
  }
}
const link = (sourceId: string, targetId: string) => runOrToast('task.addDependency', { id: targetId, blockedById: sourceId });
async function saveBaseline() {
  if (await runOrToast('view-gantt.saveBaseline', { projectId: project.id })) {
    ctx.ui.toast({ kind: 'success', text: 'view-gantt.baselineSaved' });
    showBaseline.value = true;
  }
}
const print = () => window.print();
function toggle(id: string) {
  const next = new Set(collapsed.value);
  if (!next.delete(id)) {
    next.add(id);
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
  <div class="flex h-full flex-col print:h-auto">
    <div class="flex flex-wrap items-center gap-2 px-6 py-2 ov-no-print">
      <OvInput
        v-model="query"
        type="search"
        size="sm"
        class="w-44"
        :placeholder="t('view-gantt.find')"
        :aria-label="t('view-gantt.find')"
        data-testid="gantt-find"
      />
      <OvButton size="sm" variant="outline" @click="scrollToToday">{{ t('view-gantt.today') }}</OvButton>
      <OvSegmentedControl
        v-model="zoom"
        :label="t('view-gantt.zoom')"
        :options="ZOOMS.map((z) => ({ value: z, label: t(`view-gantt.zooms.${z}`) }))"
        test-id-prefix="gantt-zoom"
      />
      <OvToggle v-model="showCritical" :label="t('view-gantt.criticalPath')" />
      <OvToggle v-model="showBaseline" :label="t('view-gantt.showBaseline')" :disabled="!project.baselines.length" />
      <OvButton size="sm" variant="ghost" class="ml-auto" data-testid="gantt-save-baseline" @click="saveBaseline"
        ><OvIcon name="flag" />{{ t('view-gantt.saveBaseline') }}</OvButton
      >
      <OvButton size="sm" variant="ghost" data-testid="gantt-print" @click="print"
        ><OvIcon name="print" />{{ t('view-gantt.print') }}</OvButton
      >
    </div>
    <div
      ref="scroller"
      class="min-h-0 flex-1 overflow-auto border-t border-base-300 print:overflow-visible"
      role="region"
      :aria-label="t('views.gantt')"
    >
      <div class="relative" :style="{ width: `${TABLE_W + chartWidth}px` }">
        <div class="sticky top-0 z-20 flex border-b border-base-300 bg-base-100">
          <div
            class="sticky left-0 z-10 grid shrink-0 items-end border-r border-base-300 bg-base-100 pb-1 text-xs text-base-content/70"
            :style="{ width: `${TABLE_W}px`, gridTemplateColumns: COLUMNS.map((w) => `${w}px`).join(' ') }"
          >
            <div class="pl-6">{{ t('view-gantt.taskName') }}</div>
            <div class="px-2">{{ t('view-gantt.assignee') }}</div>
            <div class="px-2">{{ t('view-gantt.start') }}</div>
            <div class="px-2">{{ t('view-gantt.due') }}</div>
            <div class="px-2 text-right">{{ t('view-gantt.days') }}</div>
            <div class="px-2 text-right">{{ t('view-gantt.progress') }}</div>
          </div>
          <TimeAxis :from="range.from" :to="range.to" :zoom="zoom" :px-per-day="ppd" />
        </div>
        <div class="relative">
          <div class="pointer-events-none absolute inset-y-0" :style="{ left: `${TABLE_W}px` }" aria-hidden="true">
            <div v-for="x in gridLines" :key="x" class="absolute inset-y-0 border-l border-base-200" :style="{ left: `${x}px` }" />
          </div>
          <div
            v-for="row in rows"
            :key="row.kind === 'task' ? row.task.id : row.id"
            class="flex border-b border-base-200 break-inside-avoid"
            :style="{ height: `${ROW}px` }"
          >
            <div
              class="sticky left-0 z-10 grid shrink-0 items-center border-r border-base-300 bg-base-100"
              :style="{ width: `${TABLE_W}px`, gridTemplateColumns: row.kind === 'task' ? COLUMNS.map((w) => `${w}px`).join(' ') : '1fr' }"
            >
              <h3 v-if="row.kind === 'section'" class="truncate px-2 font-semibold">{{ t(row.name) }}</h3>
              <GanttCells
                v-else
                :ws="ws"
                :task="row.task"
                :depth="row.depth"
                :expanded="!collapsed.has(row.task.id)"
                @toggle="toggle(row.task.id)"
                @open="ctx.ui.openTask(row.task.id)"
              />
            </div>
            <div class="relative shrink-0" :class="{ 'bg-base-200/40': row.kind === 'section' }" :style="{ width: `${chartWidth}px` }">
              <template v-if="row.kind === 'task'">
                <div
                  v-if="ghostOf(row.task)"
                  class="absolute top-8 h-1.5 rounded-full bg-base-content/25"
                  :style="ghostOf(row.task)"
                  :title="t('view-gantt.baseline')"
                />
                <GanttBar
                  v-if="startOf(row.task)"
                  :id="row.task.id"
                  :label="row.task.name"
                  :x="xOf(startOf(row.task)!)"
                  :width="widthOf(row.task)"
                  :px-per-day="ppd"
                  :milestone="row.task.type === 'milestone'"
                  :color-class="colorOf(row.task)"
                  :completed="row.task.completed"
                  :critical="critical.has(row.task.id)"
                  @open="ctx.ui.openTask(row.task.id)"
                  @change="(mode, days) => change(row.task, mode, days)"
                  @link="(target) => link(row.task.id, target)"
                  @linking="(delta) => (linking = delta && { from: row.task.id, ...delta })"
                />
              </template>
            </div>
          </div>
          <svg
            class="pointer-events-none absolute top-0 overflow-visible"
            :style="{ left: `${TABLE_W}px` }"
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
              :class="a.bad ? 'text-error' : 'text-base-content/50'"
              :marker-end="`url(#${markerId}-${a.bad ? 'bad' : 'ok'})`"
            />
            <line v-if="linkLine" v-bind="linkLine" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 3" class="text-primary" />
          </svg>
          <div
            class="pointer-events-none absolute inset-y-0 w-0.5 bg-error/70"
            :style="{ left: `${TABLE_W + xOf(today) + ppd / 2}px` }"
            aria-hidden="true"
          />
        </div>
      </div>
    </div>
    <p class="px-6 py-1 text-xs opacity-60 ov-no-print">{{ t('view-gantt.keyboardHint') }}</p>
    <ShiftDialog v-model="shift" />
  </div>
</template>
