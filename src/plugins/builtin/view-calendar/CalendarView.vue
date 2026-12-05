<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { dates, queries, useViewConfig, type PluginContext, type Project, type Task, type Workspace } from '@/plugin-api';
import { chipOf, OvButton, OvIcon, OvIconButton, OvSegmentedControl, OvSelect, OvToggle } from '@/shared/ui';
import CalendarWeek from './CalendarWeek.vue';
import UnscheduledDrawer from './UnscheduledDrawer.vue';
import { weeksOf, type CalendarMode, type Span } from './calendar';

/**
 * The Calendar view of a project or My tasks: tasks on their due date (bars from start to due), month or week,
 * drag to reschedule, click a day to add, a drawer with unscheduled tasks. Its options live in the view config.
 */
const { ctx, project } = defineProps<{ ctx: PluginContext; project: Project }>();
const { t, locale } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const mine = computed(() => project.kind === 'my-tasks');

interface Options {
  mode: CalendarMode;
  weekends: boolean;
  completed: boolean;
  /** `project` or `field:<id>` of an enum field. */
  colorBy: string;
}
const DEFAULTS: Options = { mode: 'month', weekends: true, completed: true, colorBy: 'project' };
const { config, update } = useViewConfig(ctx, () => project, 'calendar', {});
const options = computed<Options>(() => ({ ...DEFAULTS, ...(config.value.options as Partial<Options> | undefined) }));
const setOption = (patch: Partial<Options>) => update({ options: { ...options.value, ...patch } });
const mode = computed({ get: () => options.value.mode, set: (m: CalendarMode) => setOption({ mode: m }) });
const colorBy = computed({ get: () => options.value.colorBy, set: (c: string) => setOption({ colorBy: c }) });
const weekends = computed({ get: () => options.value.weekends, set: (v: boolean) => setOption({ weekends: v }) });
const completed = computed({ get: () => options.value.completed, set: (v: boolean) => setOption({ completed: v }) });

const today = dates.today();
const anchor = shallowRef(today);
const drawerOpen = shallowRef(false);
const dragging = shallowRef<string>();

const tasks = computed(() => queries.projectTasks(ws.value, project.id).filter((task) => options.value.completed || !task.completed));
const spans = computed<Span<Task>[]>(() =>
  tasks.value
    .filter((task) => task.dueOn)
    .map((task) => ({ item: task, start: task.startOn && task.startOn < task.dueOn! ? task.startOn : task.dueOn!, end: task.dueOn! })),
);
const unscheduled = computed(() => tasks.value.filter((task) => !task.dueOn));
const weeks = computed(() =>
  weeksOf(anchor.value, mode.value).map((week) => week.filter((day) => options.value.weekends || !dates.isWeekend(day))),
);
const weekdays = computed(() =>
  weeks.value[0]!.map((day) => dates.fromIsoDate(day).toLocaleDateString(locale.value, { weekday: 'short' })),
);
const title = computed(() => {
  if (mode.value === 'month') {
    return dates.fromIsoDate(anchor.value).toLocaleDateString(locale.value, { month: 'long', year: 'numeric' });
  }
  const week = weeks.value[0]!;
  const fmt = (day: string) => dates.fromIsoDate(day).toLocaleDateString(locale.value, { day: 'numeric', month: 'short', year: 'numeric' });
  return `${fmt(week[0]!)} – ${fmt(week.at(-1)!)}`;
});

const enumFields = computed(() =>
  (mine.value ? Object.values(ws.value.customFields) : project.customFieldIds.map((id) => ws.value.customFields[id])).filter(
    (f) => f?.type === 'enum',
  ),
);
const colorOptions = computed(() => [
  { value: 'project', label: t('view-calendar.colorByProject') },
  ...enumFields.value.map((f) => ({ value: `field:${f!.id}`, label: f!.name })),
]);
function chipClass(task: Task): string {
  if (options.value.colorBy.startsWith('field:')) {
    const field = ws.value.customFields[options.value.colorBy.slice(6)];
    return chipOf(field?.options.find((o) => o.id === task.values[field.id])?.color);
  }
  return chipOf(queries.taskProjects(ws.value, task)[0]?.color ?? project.color);
}

const run = (id: string, params: unknown) => ctx.commands.execute(id, params);
function go(step: number) {
  anchor.value = mode.value === 'month' ? dates.addMonths(anchor.value, step) : dates.addDays(anchor.value, step * 7);
}
async function addTask(day: string, name: string) {
  await run('task.create', mine.value ? { name, dueOn: day, assigneeId: ws.value.meId } : { name, dueOn: day, projectId: project.id });
}
/** New due date `day`; a start date moves along so the task keeps its length. */
async function moveTo(id: string, day: string) {
  const task = ws.value.tasks[id];
  if (!task || task.dueOn === day) {
    return;
  }
  const params: { id: string; dueOn: string; startOn?: string | null } = { id, dueOn: day };
  if (task.startOn) {
    params.startOn = task.dueOn
      ? dates.addDays(task.startOn, dates.daysBetween(task.dueOn, day))
      : task.startOn <= day
        ? task.startOn
        : null;
  }
  await run('task.update', params);
}
async function drop(day: string) {
  const id = dragging.value;
  dragging.value = undefined;
  if (id) {
    await moveTo(id, day);
  }
}
async function shift(id: string, days: number) {
  const due = ws.value.tasks[id]?.dueOn;
  if (due) {
    await moveTo(id, dates.addDays(due, days));
  }
}
</script>

<template>
  <div class="flex h-full flex-col" @dragend="dragging = undefined">
    <div class="flex flex-wrap items-center gap-2 px-6 py-2">
      <OvButton size="sm" variant="outline" data-testid="calendar-today" @click="anchor = today">{{ t('view-calendar.today') }}</OvButton>
      <OvIconButton size="sm" :label="t('view-calendar.previous')" @click="go(-1)"><OvIcon name="back" /></OvIconButton>
      <OvIconButton size="sm" :label="t('view-calendar.next')" @click="go(1)"><OvIcon name="next" /></OvIconButton>
      <h2 class="min-w-40 font-display text-lg font-semibold" aria-live="polite">{{ title }}</h2>
      <OvSegmentedControl
        v-model="mode"
        class="ml-auto"
        :label="t('view-calendar.mode')"
        :options="[
          { value: 'month', label: t('view-calendar.month') },
          { value: 'week', label: t('view-calendar.week') },
        ]"
      />
      <OvSelect v-model="colorBy" size="sm" :label="t('view-calendar.colorBy')" :options="colorOptions" />
      <OvToggle v-model="weekends" :label="t('view-calendar.weekends')" />
      <OvToggle v-model="completed" :label="t('view-calendar.showCompleted')" />
      <OvButton
        size="sm"
        variant="ghost"
        :aria-expanded="drawerOpen"
        data-testid="calendar-unscheduled-toggle"
        @click="drawerOpen = !drawerOpen"
      >
        <OvIcon name="calendar" />{{ t('view-calendar.unscheduled') }} ({{ unscheduled.length }})
      </OvButton>
    </div>
    <div class="flex min-h-0 flex-1">
      <div class="min-w-0 flex-1 overflow-y-auto px-6 pb-6">
        <div class="overflow-hidden rounded-box border border-base-300" :aria-label="t('views.calendar')" role="region">
          <div
            class="grid border-b border-base-300 bg-base-200 text-xs font-medium text-base-content/70"
            :style="{ gridTemplateColumns: `repeat(${weekdays.length}, minmax(0, 1fr))` }"
          >
            <div v-for="day in weekdays" :key="day" class="px-2 py-1.5">{{ day }}</div>
          </div>
          <CalendarWeek
            v-for="week in weeks"
            :key="week[0]"
            :days="week"
            :spans="spans"
            :today="today"
            :month="mode === 'month' ? anchor.slice(0, 7) : undefined"
            :tall="mode === 'week'"
            :chip-class="chipClass"
            @add="addTask"
            @drop="drop"
            @drag="(id) => (dragging = id)"
            @open="(id) => ctx.ui.openTask(id)"
            @shift="shift"
          />
        </div>
        <p class="mt-2 text-xs opacity-60">{{ t('view-calendar.keyboardHint') }}</p>
      </div>
      <UnscheduledDrawer
        v-if="drawerOpen"
        :tasks="unscheduled"
        :chip-class="chipClass"
        @drag="(id) => (dragging = id)"
        @open="(id) => ctx.ui.openTask(id)"
        @close="drawerOpen = false"
      />
    </div>
  </div>
</template>
