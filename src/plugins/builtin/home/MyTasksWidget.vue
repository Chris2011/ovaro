<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { DueLabel, dates, queries, type PluginContext, type Workspace } from '@/plugin-api';
import { OvAvatar, OvButton, OvCheck, OvColorDot, OvIcon, OvTabs } from '@/shared/ui';

/** My tasks on Home: Upcoming, Overdue, Completed – check them off right here. */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const me = computed(() => ws.value.users[ws.value.meId]);
const tab = shallowRef<'upcoming' | 'overdue' | 'completed'>('upcoming');
const now = dates.today();

const mine = computed(() => Object.values(ws.value.tasks).filter((x) => x.assigneeId === ws.value.meId));
const lists = computed(() => ({
  upcoming: queries.sortTasks(
    ws.value,
    mine.value.filter((x) => !x.completed && (!x.dueOn || x.dueOn >= now)),
    'due',
  ),
  overdue: queries.sortTasks(
    ws.value,
    mine.value.filter((x) => queries.isOverdue(x, now)),
    'due',
  ),
  completed: mine.value.filter((x) => x.completed).sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '')),
}));
const tabs = computed(() => [
  { value: 'upcoming' as const, label: t('home.upcoming') },
  { value: 'overdue' as const, label: t('home.overdue'), count: lists.value.overdue.length },
  { value: 'completed' as const, label: t('home.completed') },
]);
</script>

<template>
  <section class="rounded-box border border-base-300 p-5" data-testid="home-my-tasks">
    <header class="mb-2 flex items-center gap-2">
      <OvAvatar :name="me?.name" :color="me?.color" size="md" />
      <OvButton variant="bare" to="/my-tasks" class="font-semibold hover:underline">{{ t('home.myTasks') }}</OvButton>
      <OvIcon name="lock" :size="13" class="opacity-50" />
    </header>
    <OvTabs v-model="tab" :items="tabs" :label="t('home.myTasks')" />
    <OvButton
      variant="bare"
      class="mt-2 flex items-center gap-2 rounded px-2 py-1.5 text-sm opacity-60 hover:bg-base-200 hover:opacity-100"
      @click="ctx.commands.execute('task.quickAdd')"
    >
      <OvIcon name="add" />{{ t('home.createTask') }}
    </OvButton>
    <ul class="max-h-80 overflow-y-auto">
      <li v-for="task in lists[tab].slice(0, 30)" :key="task.id" class="flex items-center gap-2 border-b border-base-200 py-1.5 text-sm">
        <OvCheck
          :model-value="task.completed"
          size="sm"
          :label="t('home.markComplete')"
          @update:model-value="ctx.commands.execute('task.complete', { id: task.id })"
        />
        <OvButton
          variant="bare"
          class="min-w-0 flex-1 truncate text-left hover:underline"
          :class="{ 'line-through opacity-60': task.completed }"
          @click="ctx.ui.openTask(task.id)"
          >{{ task.name || t('home.untitled') }}</OvButton
        >
        <span
          v-for="p in queries.taskProjects(ws, task).slice(0, 1)"
          :key="p.id"
          class="hidden max-w-32 items-center gap-1 truncate rounded-full bg-base-200 px-2 text-xs sm:flex"
        >
          <OvColorDot :color="p.color" size="xs" />{{ p.name }}
        </span>
        <DueLabel :due="task.dueOn" :completed="task.completed" />
      </li>
      <li v-if="!lists[tab].length" class="py-6 text-center text-sm opacity-60">{{ t(`home.empty.${tab}`) }}</li>
    </ul>
  </section>
</template>
