<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { useServices } from '@/app/services';
import { OvAvatar, OvButton, OvChip, OvColorDot, OvIcon, OvIconButton, OvInlineText, OvPopover } from '@/shared/ui';
import { COLORS } from '@/workspace/schema';
import type { Project } from '@/workspace/types';
import { useWorkspaceStore } from '@/workspace/workspaceStore';
import ProjectCustomize from './ProjectCustomize.vue';
import { projectMenuItems } from './projectMenu';
import { projectSources } from './projectSource';
import ProjectShare from './ProjectShare.vue';

/**
 * Project name (editable), colour, favourite star, status, members with "Share", "Customize" (fields, tabs) and the
 * "…" menu (plugins add entries); "Split view" opens or closes a second project beside it.
 */
const { project, split = false } = defineProps<{ project: Project; split?: boolean }>();
const emit = defineEmits<{ split: [] }>();
const { t } = useI18n();
const { run, commands } = useServices();
const router = useRouter();
const store = useWorkspaceStore();
const colorOpen = shallowRef(false);
const menuOpen = shallowRef(false);
const shareOpen = shallowRef(false);
const customizeOpen = shallowRef(false);

const starred = computed(() => store.ws.favorites.includes(`project:${project.id}`));
const status = computed(() => (project.statusId ? store.ws.statusUpdates[project.statusId] : undefined));
const members = computed(() => project.memberIds.map((id) => store.ws.users[id]).filter((u) => !!u));
const STATUS_COLOR: Record<string, string> = { on_track: 'green', at_risk: 'yellow', off_track: 'red', on_hold: 'blue', complete: 'blue' };
/** The sync of a project from another app: connected, not connected, or no plugin here that could say. */
const sync = computed(() => {
  const app = project.source?.paused ? undefined : project.source?.app;
  if (!app) {
    return undefined;
  }
  const source = projectSources.find((s) => s.apps.includes(app));
  if (!source) {
    return { text: 'project.syncUnknown', link: 'project.syncPlugins', to: '/plugins?tab=available', on: false };
  }
  return source.connected(project)
    ? { text: 'project.syncNote', link: 'project.syncStatus', to: source.to, on: true }
    : { text: 'project.syncOff', link: 'project.syncConnect', to: source.to, on: false };
});
const extra = computed(() => projectMenuItems.filter((i) => commands.has(i.command)));

async function menu(command: string, params: Record<string, unknown> = {}) {
  menuOpen.value = false;
  await run(command, { id: project.id, projectId: project.id, ...params });
}
async function duplicate() {
  menuOpen.value = false;
  const r = await run<string>('project.duplicate', { id: project.id });
  if (r.ok) {
    await router.push(`/projects/${r.value}`);
  }
}
async function remove() {
  menuOpen.value = false;
  if (window.confirm(t('project.confirmDelete', { name: project.name }))) {
    await run('project.delete', { id: project.id });
    await router.push('/projects');
  }
}
</script>

<template>
  <header class="flex flex-wrap items-center gap-2 px-6 pt-4 pb-2">
    <OvPopover v-model:open="colorOpen" :width="232" :label="t('project.color')">
      <template #trigger="{ toggle }">
        <OvButton variant="bare" class="rounded-lg" :aria-label="t('project.color')" @click="toggle"
          ><OvColorDot :color="project.color" size="lg"
        /></OvButton>
      </template>
      <div class="grid grid-cols-5 gap-2 p-2">
        <OvButton
          v-for="c in COLORS"
          :key="c"
          variant="bare"
          class="rounded-lg p-1 hover:bg-base-200"
          :class="{ 'ring-2 ring-primary': c === project.color }"
          :aria-label="c"
          @click="(run('project.update', { id: project.id, color: c }), (colorOpen = false))"
        >
          <OvColorDot :color="c" size="md" />
        </OvButton>
      </div>
    </OvPopover>
    <OvInlineText
      class="max-w-md min-w-40"
      size="xl"
      :value="project.name"
      :label="t('project.name')"
      data-testid="project-name"
      @commit="(name) => run('project.update', { id: project.id, name })"
    />
    <OvIconButton
      size="sm"
      :label="starred ? t('project.unstar') : t('project.star')"
      :class="starred ? 'text-warning' : ''"
      data-testid="project-star"
      @click="run('favorite.toggle', { ref: `project:${project.id}` })"
    >
      <OvIcon name="star" :filled="starred" />
    </OvIconButton>
    <OvChip v-if="status" :color="STATUS_COLOR[status.status] ?? 'cool-gray'">{{ t(`status.${status.status}`) }}</OvChip>
    <OvChip v-if="project.archived" color="cool-gray">{{ t('project.archived') }}</OvChip>
    <OvButton
      v-if="project.source"
      variant="bare"
      :href="project.source.url"
      target="_blank"
      rel="noopener noreferrer"
      class="flex items-center gap-1 rounded-full bg-base-200 px-2 py-0.5 text-xs hover:bg-base-300"
      :title="t(project.source.paused ? 'project.importedFrom' : 'project.syncedWith', { app: project.source.label })"
      data-testid="project-source"
    >
      <OvIcon :name="project.source.paused ? 'download' : 'repeat'" :size="12" />{{ project.source.label }}
    </OvButton>
    <div class="ml-auto flex items-center gap-2">
      <OvButton
        variant="bare"
        class="flex items-center gap-2 rounded-full py-0.5 pr-2 pl-0.5 hover:bg-base-200"
        :aria-label="t('project.share')"
        data-testid="project-share-open"
        @click="shareOpen = true"
      >
        <span class="flex -space-x-1.5">
          <OvAvatar v-for="m in members.slice(0, 5)" :key="m.id" :name="m.name" :color="m.color" size="sm" class="ring-2 ring-base-100" />
        </span>
        <OvIcon name="share" :size="14" /><span class="text-sm max-sm:hidden">{{ t('project.share') }}</span>
      </OvButton>
      <OvIconButton
        size="sm"
        :label="split ? t('project.split.close') : t('project.split.open')"
        :class="split ? 'text-primary' : ''"
        :aria-pressed="split"
        data-testid="project-split"
        @click="emit('split')"
      >
        <OvIcon name="columns" />
      </OvIconButton>
      <OvButton size="sm" variant="ghost" data-testid="project-customize-open" @click="customizeOpen = true">
        <OvIcon name="settings" /><span class="max-sm:hidden">{{ t('project.customize') }}</span>
      </OvButton>
      <ProjectShare v-model:open="shareOpen" :project="project" />
      <ProjectCustomize v-model:open="customizeOpen" :project="project" />
      <OvPopover v-model:open="menuOpen" :width="240" align="end" :label="t('project.menu')">
        <template #trigger="{ toggle }">
          <OvIconButton size="sm" :label="t('project.menu')" data-testid="project-menu" @click="toggle"
            ><OvIcon name="more"
          /></OvIconButton>
        </template>
        <div role="menu" class="flex flex-col">
          <OvButton
            variant="bare"
            role="menuitem"
            class="flex items-center gap-2 rounded-md px-3 py-1.5 text-left hover:bg-base-200"
            @click="duplicate"
            ><OvIcon name="copy" />{{ t('project.duplicate') }}</OvButton
          >
          <OvButton
            variant="bare"
            role="menuitem"
            class="flex items-center gap-2 rounded-md px-3 py-1.5 text-left hover:bg-base-200"
            @click="menu('project.update', { archived: !project.archived })"
          >
            <OvIcon name="archive" />{{ project.archived ? t('project.unarchive') : t('project.archive') }}
          </OvButton>
          <OvButton
            v-for="item in extra"
            :key="item.id"
            variant="bare"
            role="menuitem"
            class="flex items-center gap-2 rounded-md px-3 py-1.5 text-left hover:bg-base-200"
            :data-testid="`project-menu-${item.id}`"
            @click="menu(item.command)"
          >
            <OvIcon :name="item.icon" />{{ t(item.label) }}
          </OvButton>
          <OvButton
            variant="bare"
            role="menuitem"
            class="flex items-center gap-2 rounded-md px-3 py-1.5 text-left text-error hover:bg-base-200"
            @click="remove"
            ><OvIcon name="delete" />{{ t('project.delete') }}</OvButton
          >
        </div>
      </OvPopover>
    </div>
    <!-- a synced project is shared with the other app: say so every time, and whether the connection is there -->
    <p
      v-if="project.source && sync"
      class="flex basis-full items-start gap-1.5 text-xs"
      :class="sync.on ? 'text-info' : 'text-warning'"
      data-testid="project-sync-note"
      :data-connected="sync.on"
    >
      <OvIcon :name="sync.on ? 'repeat' : 'bell'" :size="12" class="mt-0.5 shrink-0" />
      <span>
        {{ t(sync.text, { app: project.source.label }) }}
        <OvButton variant="bare" :to="sync.to" class="underline" data-testid="project-sync-link">{{ t(sync.link) }}</OvButton>
      </span>
    </p>
  </header>
</template>
