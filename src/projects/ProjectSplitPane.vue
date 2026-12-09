<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { OvButton, OvColorDot, OvEmpty, OvIcon, OvIconButton } from '@/shared/ui';
import ProjectPicker from '@/task/ProjectPicker.vue';
import type { Project } from '@/workspace/types';
import ProjectViewHost from './ProjectViewHost.vue';

/**
 * The second project of the split view: pick a project, see its tabs. Rows and sections dragged between the two Lists
 * move into the other project (the List does that).
 */
const { project, view, exclude, link } = defineProps<{
  project?: Project;
  view?: string;
  exclude: string;
  link: (kind: string) => string;
}>();
const emit = defineEmits<{ pick: [projectId: string]; close: [] }>();
const { t } = useI18n();
</script>

<template>
  <section class="flex min-h-0 min-w-0 flex-1 flex-col" :aria-label="t('project.split.pane')" data-testid="split-pane">
    <div class="flex items-center gap-2 px-6 pt-4 pb-2">
      <ProjectPicker :label="t('project.split.pick')" :exclude="[exclude]" @pick="(id) => emit('pick', id)">
        <template #trigger="{ toggle }">
          <OvButton variant="ghost" size="sm" data-testid="split-pick" @click="toggle">
            <OvColorDot v-if="project" :color="project.color" size="md" />
            <span class="truncate text-base font-semibold">{{ project?.name ?? t('project.split.pick') }}</span>
            <OvIcon name="down" />
          </OvButton>
        </template>
      </ProjectPicker>
      <OvIconButton class="ml-auto" size="sm" :label="t('project.split.close')" data-testid="split-close" @click="emit('close')">
        <OvIcon name="close" />
      </OvIconButton>
    </div>
    <ProjectViewHost v-if="project" :project="project" :view="view" :base="`/projects/${project.id}`" :link="link" />
    <OvEmpty v-else icon="columns" :title="t('project.split.empty')" :text="t('project.split.emptyText')" />
  </section>
</template>
