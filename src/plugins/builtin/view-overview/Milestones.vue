<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { DueLabel, queries, type PluginContext, type Project, type Workspace } from '@/plugin-api';
import { OvButton, OvCheck } from '@/shared/ui';

/** The project's milestones by due date; check them off here. */
const { ctx, project } = defineProps<{ ctx: PluginContext; project: Project }>();
const { t } = useI18n();
const milestones = computed(() =>
  queries
    .projectTasksDeep(ctx.workspace.get() as Workspace, project.id)
    .filter((x) => x.type === 'milestone')
    .sort((a, b) => (a.dueOn ?? '9999').localeCompare(b.dueOn ?? '9999')),
);
</script>

<template>
  <section :aria-label="t('view-overview.milestones')">
    <h2 class="mb-2 text-lg font-semibold">{{ t('view-overview.milestones') }}</h2>
    <p v-if="!milestones.length" class="text-sm opacity-60">{{ t('view-overview.noMilestones') }}</p>
    <ul class="flex flex-col gap-1">
      <li v-for="m in milestones" :key="m.id" class="flex items-center gap-3 rounded-md px-1 py-1 hover:bg-base-200">
        <OvCheck
          :model-value="m.completed"
          shape="milestone"
          :label="t('view-overview.complete', { name: m.name })"
          @update:model-value="ctx.commands.execute('task.complete', { id: m.id, completed: $event })"
        />
        <OvButton
          variant="bare"
          class="min-w-0 flex-1 truncate text-left text-sm"
          :class="m.completed ? 'line-through opacity-60' : ''"
          @click="ctx.ui.openTask(m.id)"
        >
          {{ m.name }}
        </OvButton>
        <DueLabel :due="m.dueOn" :completed="m.completed" />
      </li>
    </ul>
  </section>
</template>
