<script setup lang="ts">
import { computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { useServices } from '@/app/services';
import { OvButton, OvEmpty } from '@/shared/ui';
import { useWorkspaceStore } from '@/workspace/workspaceStore';
import ProjectHeader from './ProjectHeader.vue';
import ProjectViewHost from './ProjectViewHost.vue';

/** A project: header and its tabs (`/projects/<id>/<view>`). */
const { t } = useI18n();
const route = useRoute();
const { run } = useServices();
const store = useWorkspaceStore();
const id = computed(() => String(route.params.id));
const project = computed(() => store.ws.projects[id.value]);
const view = computed(() => (route.params.view ? String(route.params.view) : undefined));

watch(
  id,
  (pid) => {
    if (store.ws.projects[pid]) {
      void run('workspace.visit', { ref: `project:${pid}` });
    }
  },
  { immediate: true },
);
</script>

<template>
  <div v-if="project" class="flex h-full flex-col">
    <ProjectHeader :project="project" />
    <ProjectViewHost :project="project" :view="view" :base="`/projects/${project.id}`" />
  </div>
  <OvEmpty v-else icon="search" :title="t('project.notFound')">
    <OvButton to="/projects" variant="primary" class="mt-4">{{ t('nav.projects') }}</OvButton>
  </OvEmpty>
</template>
