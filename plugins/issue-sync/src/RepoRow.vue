<script setup lang="ts">
import { useClipboard } from '@vueuse/core';
import { computed, shallowRef, type ShallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Id, PluginContext, Workspace } from '@/plugin-api';
import { OvButton, OvChip, OvColorDot, OvIcon, OvInput, OvToggle } from '@/shared/ui';
import type { Links } from './engine';
import { hookUrl } from './hooks';
import { TICKETS_ONLY, type Repo } from './types';

/**
 * A repository (Jira or Redmine project, Trello board): "Bring to Ovaro", or – once it is a project – "Sync now" at the same place, with its
 * own switches below: sync on or off, open, instant updates, unlink.
 */
const { ctx, state, repo, projectId, loading } = defineProps<{
  ctx: PluginContext;
  state: ShallowRef<{ links: Links; busy?: Id; errors: Record<Id, string> }>;
  repo: Repo;
  projectId?: Id;
  loading: boolean;
}>();
const emit = defineEmits<{ mirror: [] }>();
const { t, locale } = useI18n();
const run = (id: string, params: unknown) => ctx.commands.execute(id, params);

const project = computed(() => (projectId ? (ctx.workspace.get() as Workspace).projects[projectId] : undefined));
const link = computed(() => (projectId ? state.value.links.projects[projectId] : undefined));
const conflicts = computed(
  () => state.value.links.conflicts.filter((c) => state.value.links.tasks[c.taskId]?.projectId === projectId).length,
);
const when = computed(() =>
  link.value?.syncedAt
    ? new Date(link.value.syncedAt).toLocaleString(locale.value, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : t('issue-sync.never'),
);
const hook = computed(() => (link.value?.hook ? hookUrl(link.value.hook) : ''));
const hookOpen = shallowRef(false);
const { copy, copied } = useClipboard({ copiedDuring: 2000 });
</script>

<template>
  <!-- the button keeps its place when the repository becomes a project: what a project has more comes below -->
  <li class="grid items-center gap-x-3 gap-y-2 px-4 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto]">
    <div class="flex min-w-0 items-center gap-3">
      <OvColorDot :color="project?.color" />
      <div class="min-w-0 flex-1">
        <p class="truncate font-medium" :title="repo.name">{{ project?.name ?? repo.name }}</p>
        <p class="truncate text-xs opacity-60">
          {{ project ? t('issue-sync.linkedSince', { when }) : t('issue-sync.notLinked') }}
        </p>
      </div>
      <OvChip v-if="conflicts" color="orange">{{ t('issue-sync.conflictCount', { n: conflicts }) }}</OvChip>
    </div>
    <OvButton
      size="sm"
      class="justify-self-start"
      :variant="project ? 'default' : 'primary'"
      :loading="loading"
      :data-testid="`issue-sync-mirror-${repo.id}`"
      @click="emit('mirror')"
      ><OvIcon v-if="!loading" name="repeat" />{{ project ? t('issue-sync.syncNow') : t('issue-sync.import') }}</OvButton
    >
    <div v-if="project && link" class="flex flex-wrap items-center gap-x-3 gap-y-1 sm:col-span-2">
      <OvToggle
        :model-value="link.live"
        :label="t('issue-sync.keepSyncing')"
        :data-testid="`issue-sync-live-${projectId}`"
        @update:model-value="(live: boolean) => run('issue-sync.setLive', { projectId, live })"
      />
      <OvButton size="xs" variant="ghost" :to="`/projects/${projectId}`">{{ t('issue-sync.openProject') }}</OvButton>
      <OvButton
        v-if="!TICKETS_ONLY.includes(project.source?.app ?? '')"
        size="xs"
        variant="ghost"
        :aria-expanded="hookOpen"
        :data-testid="`issue-sync-hook-${projectId}`"
        @click="hookOpen = !hookOpen"
        ><OvIcon name="bell" />{{ hook ? t('issue-sync.instantOn') : t('issue-sync.instant') }}</OvButton
      >
      <OvButton size="xs" variant="ghost" @click="run('issue-sync.unlink', { projectId })">{{ t('issue-sync.unlink') }}</OvButton>
    </div>
    <div v-if="project && hookOpen" class="flex flex-col gap-2 rounded-box bg-base-200 p-3 text-xs sm:col-span-2">
      <template v-if="hook">
        <p>{{ t(`issue-sync.hookHint.${project.source?.app}`) }}</p>
        <div class="flex flex-wrap gap-2">
          <OvInput
            :model-value="hook"
            readonly
            size="sm"
            class="min-w-0 flex-1 basis-64"
            :aria-label="t('issue-sync.hookUrl')"
            data-testid="issue-sync-hook-url"
          />
          <OvButton size="xs" @click="copy(hook)"
            ><OvIcon :name="copied ? 'check' : 'copy'" />{{ copied ? t('issue-sync.copied') : t('issue-sync.copy') }}</OvButton
          >
          <OvButton size="xs" variant="ghost" @click="run('issue-sync.setHook', { projectId, on: false })">{{
            t('issue-sync.hookOff')
          }}</OvButton>
        </div>
        <p v-if="!link?.live" class="opacity-70">{{ t('issue-sync.hookPaused') }}</p>
      </template>
      <template v-else>
        <p>{{ t('issue-sync.hookIntro') }}</p>
        <OvButton
          size="xs"
          class="self-start"
          data-testid="issue-sync-hook-on"
          @click="run('issue-sync.setHook', { projectId, on: true })"
          >{{ t('issue-sync.hookOn') }}</OvButton
        >
      </template>
    </div>
    <p v-if="projectId && state.value.errors[projectId]" class="text-xs text-error sm:col-span-2">{{ state.value.errors[projectId] }}</p>
  </li>
</template>
