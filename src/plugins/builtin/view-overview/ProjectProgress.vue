<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { queries, type PluginContext, type Project, type Workspace } from '@/plugin-api';
import { OvProgress } from '@/shared/ui';

/** How far the project is: completed of all tasks, and how many are overdue. */
const { ctx, project } = defineProps<{ ctx: PluginContext; project: Project }>();
const { t } = useI18n();
const tasks = computed(() => queries.projectTasks(ctx.workspace.get() as Workspace, project.id));
const progress = computed(() => queries.progress(tasks.value));
const overdue = computed(() => tasks.value.filter((x) => queries.isOverdue(x)).length);
</script>

<template>
  <section :aria-label="t('view-overview.progress')">
    <h2 class="mb-2 text-lg font-semibold">{{ t('view-overview.progress') }}</h2>
    <OvProgress :value="progress.done" :max="Math.max(1, progress.total)" :label="t('view-overview.progress')" />
    <p class="mt-1 flex justify-between text-sm">
      <span>{{ t('view-overview.doneOf', { done: progress.done, total: progress.total }) }}</span>
      <span :class="overdue ? 'text-error' : 'opacity-60'">{{ t('view-overview.overdue', { n: overdue }) }}</span>
    </p>
  </section>
</template>
