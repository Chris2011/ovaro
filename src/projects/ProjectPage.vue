<script setup lang="ts">
import { computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { useServices } from '@/app/services';
import { OvButton, OvEmpty } from '@/shared/ui';
import { useWorkspaceStore } from '@/workspace/workspaceStore';
import ProjectHeader from './ProjectHeader.vue';
import ProjectSplitPane from './ProjectSplitPane.vue';
import ProjectViewHost from './ProjectViewHost.vue';

/**
 * A project: header and its tabs (`/projects/<id>/<view>`). `?split=<project>&splitView=<view>` opens a second project
 * beside it (the split view; `?split=` alone asks which one) – side by side on wide screens, one above the other on
 * narrow ones.
 */
const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const { run } = useServices();
const store = useWorkspaceStore();
const id = computed(() => String(route.params.id));
const project = computed(() => store.ws.projects[id.value]);
const view = computed(() => (route.params.view ? String(route.params.view) : undefined));
const split = computed(() => (typeof route.query.split === 'string' ? route.query.split : undefined));
const splitView = computed(() => (typeof route.query.splitView === 'string' ? route.query.splitView : undefined));

/** The address of this page with a main tab and the split's project and tab. */
function address(main: string | undefined, other: string | undefined, otherView: string | undefined) {
  const query = new URLSearchParams();
  if (other !== undefined) {
    query.set('split', other);
    if (otherView) {
      query.set('splitView', otherView);
    }
  }
  const qs = query.toString();
  return `/projects/${id.value}${main ? `/${main}` : ''}${qs ? `?${qs}` : ''}`;
}
const mainLink = (kind: string) => address(kind, split.value, splitView.value);
const splitLink = (kind: string) => address(view.value, split.value, kind);
const openSplit = (other: string | undefined) => router.push(address(view.value, other, undefined));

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
  <div v-if="project" class="flex h-full min-h-0 flex-col lg:flex-row">
    <div class="flex min-h-0 min-w-0 flex-1 flex-col">
      <ProjectHeader :project="project" :split="split !== undefined" @split="openSplit(split === undefined ? '' : undefined)" />
      <ProjectViewHost :project="project" :view="view" :base="`/projects/${project.id}`" :link="mainLink" />
    </div>
    <ProjectSplitPane
      v-if="split !== undefined"
      class="border-t border-base-300 lg:border-t-0 lg:border-l"
      :project="split ? store.ws.projects[split] : undefined"
      :view="splitView"
      :exclude="project.id"
      :link="splitLink"
      @pick="openSplit"
      @close="openSplit(undefined)"
    />
  </div>
  <OvEmpty v-else icon="search" :title="t('project.notFound')">
    <OvButton to="/projects" variant="primary" class="mt-4">{{ t('nav.projects') }}</OvButton>
  </OvEmpty>
</template>
