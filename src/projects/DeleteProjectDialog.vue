<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { OvButton, OvCheckbox, OvDialog } from '@/shared/ui';
import { projectDeleteQuestion } from '@/task/deleteTasks';
import { useWorkspaceStore } from '@/workspace/workspaceStore';
import { projectSources } from './projectSource';

/** Asks before a project is deleted; a synced one asks too whether it goes in the app it syncs with (off by default). */
const { t } = useI18n();
const store = useWorkspaceStore();
const original = shallowRef(false);
watch(projectDeleteQuestion, () => (original.value = false));

const project = computed(() => store.ws.projects[projectDeleteQuestion.value?.id ?? '']);
const app = computed(() => {
  const source = project.value?.source;
  return source && projectSources.some((s) => s.deletesOriginal && s.apps.includes(source.app)) ? source.label : undefined;
});

function close(yes: boolean) {
  const question = projectDeleteQuestion.value;
  projectDeleteQuestion.value = undefined;
  question?.answer({ yes, original: yes && !!app.value && original.value });
}
</script>

<template>
  <OvDialog
    :open="!!projectDeleteQuestion"
    :label="t('project.deleteDialog')"
    :close-label="t('nav.close')"
    @update:open="(open: boolean) => !open && close(false)"
  >
    <div v-if="project" class="p-5" data-testid="project-delete-dialog">
      <h2 class="mb-2 font-display text-lg break-words">{{ t('project.deleteTitle', { name: project.name }) }}</h2>
      <p class="text-sm opacity-80">{{ t('project.deleteText') }}</p>
      <template v-if="app">
        <OvCheckbox v-model="original" class="mt-4" :label="t('project.deleteOriginal', { app })" data-testid="project-delete-original" />
        <p class="mt-1 text-xs opacity-70" :class="{ 'text-error opacity-100': original }">
          {{ original ? t('project.deleteOriginalOn', { app }) : t('project.deleteOriginalOff', { app }) }}
        </p>
      </template>
      <div class="mt-5 flex flex-wrap justify-end gap-2">
        <OvButton data-testid="project-delete-cancel" @click="close(false)">{{ t('task.deleteCancel') }}</OvButton>
        <OvButton variant="error" autofocus data-testid="project-delete-confirm" @click="close(true)">{{ t('project.delete') }}</OvButton>
      </div>
    </div>
  </OvDialog>
</template>
