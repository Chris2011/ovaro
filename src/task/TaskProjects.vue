<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { tr } from '@/shared/i18n/i18n';
import { OvButton, OvColorDot, OvIcon, OvIconButton, OvSelect } from '@/shared/ui';
import type { Task } from '@/workspace/types';
import { useWorkspaceStore } from '@/workspace/workspaceStore';
import ProjectPicker from './ProjectPicker.vue';

/** The projects a task lives in, each with its section (changeable) and "move to another project", plus "add to project" (multi-homing). */
const { task } = defineProps<{ task: Task }>();
const { t } = useI18n();
const { run } = useServices();
const store = useWorkspaceStore();

const rows = computed(() =>
  task.memberships
    .map((m) => ({ m, project: store.ws.projects[m.projectId] }))
    .filter((r) => !!r.project)
    .map(({ m, project }) => ({
      projectId: m.projectId,
      sectionId: m.sectionId,
      project: project!,
      sections: project!.sectionIds.map((id) => ({ value: id, label: tr(store.ws.sections[id]?.name ?? '') })),
    })),
);
const member = computed(() => task.memberships.map((m) => m.projectId));
</script>

<template>
  <div class="flex flex-col gap-1">
    <div v-for="row in rows" :key="row.projectId" class="group flex items-center gap-2">
      <OvButton
        variant="bare"
        :to="`/projects/${row.projectId}`"
        class="flex min-w-0 items-center gap-2 rounded-md px-1 py-0.5 text-sm hover:bg-base-200"
      >
        <OvColorDot :color="row.project.color" />
        <span class="truncate">{{ row.project.name }}</span>
      </OvButton>
      <OvSelect
        :model-value="row.sectionId"
        size="sm"
        :options="row.sections"
        :label="t('task.section')"
        @update:model-value="(sectionId: string) => run('task.move', { id: task.id, sectionId })"
      />
      <ProjectPicker
        :label="t('task.moveToProject')"
        :exclude="member"
        @pick="(projectId) => run('task.moveToProject', { ids: [task.id], projectId, fromProjectId: row.projectId })"
      >
        <template #trigger="{ toggle }">
          <OvIconButton
            size="xs"
            class="opacity-0 group-hover:opacity-100 focus:opacity-100"
            :label="t('task.moveToProject')"
            @click.stop="toggle"
          >
            <OvIcon name="arrow-right" />
          </OvIconButton>
        </template>
      </ProjectPicker>
      <OvIconButton
        size="xs"
        class="opacity-0 group-hover:opacity-100 focus:opacity-100"
        :label="t('task.removeFromProject')"
        @click="run('task.removeFromProject', { id: task.id, projectId: row.projectId })"
      >
        <OvIcon name="close" />
      </OvIconButton>
    </div>
    <ProjectPicker
      :label="t('task.addToProject')"
      :exclude="member"
      @pick="(projectId) => run('task.addToProject', { id: task.id, projectId })"
    >
      <template #trigger="{ toggle }">
        <OvButton
          variant="bare"
          class="flex items-center gap-1 rounded-md px-1 py-0.5 text-sm opacity-60 hover:bg-base-200 hover:opacity-100"
          data-field="projects"
          @click.stop="toggle"
        >
          <OvIcon name="add" :size="14" />{{ t('task.addToProject') }}
        </OvButton>
      </template>
    </ProjectPicker>
  </div>
</template>
