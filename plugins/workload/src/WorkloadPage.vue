<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { dates, type Id, type PluginContext, type Task, type User, type Workspace } from '@/plugin-api';
import { OvAvatar, OvButton, OvIcon, OvIconButton, OvPageHeader, OvSegmentedControl, OvSelect, bgOf } from '@/shared/ui';
import { capacityOf, columnOf, onVacation, shiftTo, spreadDays, workload, workloadTasks, type Measure } from './effort';
import PersonSettings from './PersonSettings.vue';
import WorkloadCell from './WorkloadCell.vue';

/**
 * Workload: one row per person, one column per day or week; effort against capacity. Rows open to show the tasks as
 * chips that can be dragged to another person or day.
 */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t, locale } = useI18n();
const route = useRoute();
const ws = computed(() => ctx.workspace.get() as Workspace);
const zoom = shallowRef<'days' | 'weeks'>('days');
const measure = shallowRef<string>('count');
const scope = shallowRef(
  route.query.portfolio
    ? `portfolio:${String(route.query.portfolio)}`
    : route.query.project
      ? `project:${String(route.query.project)}`
      : 'all',
);
const start = shallowRef(dates.startOfWeek(dates.today()));
const expanded = shallowRef(new Set<Id>());

const columns = computed(() =>
  zoom.value === 'days'
    ? Array.from({ length: 14 }, (_, i) => dates.addDays(start.value, i))
    : Array.from({ length: 10 }, (_, i) => dates.addDays(start.value, i * 7)),
);
const step = (dir: number) => (start.value = dates.addDays(start.value, dir * (zoom.value === 'days' ? 7 : 28)));

function projectsOf(portfolioId: Id, seen = new Set<Id>()): Id[] {
  if (seen.has(portfolioId)) {
    return [];
  }
  seen.add(portfolioId);
  return (ws.value.portfolios[portfolioId]?.items ?? []).flatMap((item) => {
    const [kind, id = ''] = item.split(':');
    return kind === 'project' ? [id] : projectsOf(id, seen);
  });
}
const projectIds = computed(() => {
  const [kind, id = ''] = scope.value.split(':');
  return kind === 'project' ? [id] : kind === 'portfolio' ? projectsOf(id) : undefined;
});
const scopeOptions = computed(() => [
  { value: 'all', label: t('workload.allWork') },
  ...Object.values(ws.value.projects)
    .filter((p) => p.kind === 'project' && !p.archived)
    .map((p) => ({ value: `project:${p.id}`, label: p.name })),
  ...Object.values(ws.value.portfolios).map((p) => ({ value: `portfolio:${p.id}`, label: `${t('workload.portfolio')}: ${p.name}` })),
]);
const measureOptions = computed(() => [
  { value: 'count', label: t('workload.measures.count') },
  { value: 'minutes', label: t('workload.measures.hours') },
  ...Object.values(ws.value.customFields)
    .filter((f) => f.type === 'number')
    .map((f) => ({ value: `field:${f.id}`, label: f.name })),
]);
const unit = computed(() =>
  measure.value === 'count'
    ? t('workload.units.tasks')
    : measure.value === 'minutes'
      ? 'h'
      : (measureOptions.value.find((o) => o.value === measure.value)?.label ?? ''),
);

const tasks = computed(() => workloadTasks(ws.value, projectIds.value));
const cells = computed(() => workload(tasks.value, measure.value as Measure, zoom.value));
const people = computed(() =>
  Object.values(ws.value.users).sort((a, b) => (a.id === ws.value.meId ? -1 : b.id === ws.value.meId ? 1 : a.name.localeCompare(b.name))),
);
const grid = computed(() => ({ gridTemplateColumns: `14rem repeat(${columns.value.length}, minmax(3.25rem, 1fr))` }));

/** A person's tasks in view, each placed from its first to its last column. */
function chipsOf(user: User) {
  const cols = columns.value;
  const last = dates.addDays(cols[cols.length - 1]!, zoom.value === 'weeks' ? 6 : 0);
  return tasks.value
    .filter((task) => task.assigneeId === user.id)
    .map((task) => {
      const days = spreadDays(task).filter((d) => d >= cols[0]! && d <= last);
      if (!days.length) {
        return undefined;
      }
      const from = cols.indexOf(columnOf(days[0]!, zoom.value));
      const to = cols.indexOf(columnOf(days[days.length - 1]!, zoom.value));
      return { task, style: { gridColumn: `${from + 2} / ${to + 3}` } };
    })
    .filter((c) => !!c);
}
const colorOf = (task: Task) => ws.value.projects[task.memberships[0]?.projectId ?? '']?.color;
function toggle(id: Id) {
  const next = new Set(expanded.value);
  if (!next.delete(id)) {
    next.add(id);
  }
  expanded.value = next;
}
function drag(e: DragEvent, task: Task) {
  e.dataTransfer?.setData('text/plain', task.id);
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move';
  }
}
/** A chip dropped on a cell: assign it to that person and move its dates to that column, in one undo step. */
async function drop(taskId: Id, userId: Id, column: string) {
  const task = ws.value.tasks[taskId];
  if (!task) {
    return;
  }
  const changes = { ...(task.assigneeId !== userId ? { assigneeId: userId } : {}), ...shiftTo(task, column, zoom.value) };
  if (Object.keys(changes).length) {
    await ctx.commands.execute('task.update', { id: taskId, ...changes });
  }
}
const head = (iso: string) =>
  zoom.value === 'days'
    ? dates.fromIsoDate(iso).toLocaleDateString(locale.value, { weekday: 'short', day: 'numeric' })
    : dates.fromIsoDate(iso).toLocaleDateString(locale.value, { day: 'numeric', month: 'short' });
const cellLabel = (user: User, column: string) => `${user.name}, ${head(column)}`;
const today = dates.today();
</script>

<template>
  <section class="flex flex-col gap-4 px-6 py-8">
    <OvPageHeader :title="t('workload.name')" :subtitle="t('workload.subtitle')" />
    <div class="flex flex-wrap items-center gap-2">
      <OvSelect v-model="scope" size="sm" :label="t('workload.scope')" :options="scopeOptions" data-testid="workload-scope" />
      <OvSelect v-model="measure" size="sm" :label="t('workload.measure')" :options="measureOptions" />
      <OvSegmentedControl
        v-model="zoom"
        :label="t('workload.zoom')"
        :options="[
          { value: 'days', label: t('workload.days') },
          { value: 'weeks', label: t('workload.weeks') },
        ]"
      />
      <span class="ml-auto flex items-center gap-1">
        <OvIconButton size="sm" :label="t('workload.earlier')" @click="step(-1)"><OvIcon name="back" /></OvIconButton>
        <OvButton size="sm" variant="ghost" @click="start = dates.startOfWeek(today)">{{ t('workload.today') }}</OvButton>
        <OvIconButton size="sm" :label="t('workload.later')" @click="step(1)"><OvIcon name="next" /></OvIconButton>
      </span>
    </div>

    <div class="overflow-x-auto rounded-box border border-base-300" data-testid="workload-grid">
      <div class="grid min-w-max" :style="grid">
        <div class="sticky left-0 z-10 border-r border-b border-base-300 bg-base-100 px-3 py-2 text-xs opacity-70">
          {{ t('workload.person') }}
        </div>
        <div
          v-for="c in columns"
          :key="c"
          class="border-r border-b border-base-300 px-1 py-2 text-center text-xs"
          :class="[
            zoom === 'days' && dates.isWeekend(c) ? 'bg-base-200/60 opacity-60' : '',
            columnOf(today, zoom) === c ? 'font-semibold text-primary' : 'opacity-70',
          ]"
        >
          {{ head(c) }}
        </div>

        <template v-for="u in people" :key="u.id">
          <div class="sticky left-0 z-10 flex items-center gap-2 border-r border-b border-base-300 bg-base-100 px-2">
            <OvIconButton
              size="xs"
              :label="expanded.has(u.id) ? t('workload.hideTasks', { name: u.name }) : t('workload.showTasks', { name: u.name })"
              @click="toggle(u.id)"
            >
              <OvIcon :name="expanded.has(u.id) ? 'down' : 'next'" />
            </OvIconButton>
            <OvAvatar :name="u.name" :color="u.color" />
            <span class="min-w-0 flex-1 truncate text-sm">{{ u.name }}</span>
            <span class="text-xs tabular-nums opacity-60" :title="t('workload.capacity')">{{ u.capacity }} h</span>
            <PersonSettings :ctx="ctx" :user="u" />
          </div>
          <div v-for="c in columns" :key="c" class="grid border-b border-base-300">
            <WorkloadCell
              :ctx="ctx"
              :value="cells.get(`${u.id}|${c}`)?.value ?? 0"
              :task-ids="cells.get(`${u.id}|${c}`)?.taskIds ?? []"
              :capacity="capacityOf(u, c, zoom)"
              :vacation="zoom === 'days' && onVacation(u, c)"
              :label="cellLabel(u, c)"
              :unit="unit"
              @drop="(id) => drop(id, u.id, c)"
            />
          </div>
          <template v-if="expanded.has(u.id)">
            <div v-for="chip in chipsOf(u)" :key="chip.task.id" class="contents">
              <div class="sticky left-0 z-10 border-r border-base-300 bg-base-100" />
              <OvButton
                variant="bare"
                draggable="true"
                class="my-0.5 cursor-grab truncate rounded-md px-2 py-1 text-left text-xs text-base-100"
                :class="bgOf(colorOf(chip.task))"
                :style="chip.style"
                :title="chip.task.name"
                @dragstart="(e: DragEvent) => drag(e, chip.task)"
                @click="ctx.ui.openTask(chip.task.id)"
              >
                {{ chip.task.name }}
              </OvButton>
            </div>
            <p v-if="!chipsOf(u).length" class="col-span-full border-b border-base-300 px-4 py-2 text-xs opacity-60">
              {{ t('workload.noTasksInView') }}
            </p>
          </template>
        </template>
      </div>
    </div>
    <p class="text-xs opacity-60">{{ t('workload.hint') }}</p>
  </section>
</template>
