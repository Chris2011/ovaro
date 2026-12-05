<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { OvAvatar } from '@/shared/ui';
import { myTasksProject } from '@/workspace/queries';
import { useWorkspaceStore } from '@/workspace/workspaceStore';
import ProjectViewHost from './ProjectViewHost.vue';

/** My tasks: my private list (Recently assigned, Do today, Do next week, Do later) in List, Board or Calendar. */
const { t } = useI18n();
const route = useRoute();
const store = useWorkspaceStore();
const project = computed(() => myTasksProject(store.ws));
const me = computed(() => store.ws.users[store.ws.meId]);
const view = computed(() => (route.params.view ? String(route.params.view) : undefined));
</script>

<template>
  <div v-if="project" class="flex h-full flex-col">
    <header class="flex items-center gap-3 px-6 pt-4 pb-2">
      <OvAvatar :name="me?.name" :color="me?.color" size="md" />
      <h1 class="font-display text-2xl font-semibold" data-testid="my-tasks-title">{{ t('myTasks.title') }}</h1>
    </header>
    <ProjectViewHost :project="project" :view="view" base="/my-tasks" />
  </div>
</template>
