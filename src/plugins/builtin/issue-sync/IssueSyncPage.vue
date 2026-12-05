<script setup lang="ts">
import { useClipboard } from '@vueuse/core';
import { computed, shallowRef, type ShallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Id, PluginContext, Workspace } from '@/plugin-api';
import { OvButton, OvChip, OvIcon, OvInput, OvPageHeader, OvSelect, OvToggle } from '@/shared/ui';
import type { Links } from './engine';
import { hookUrl } from './hooks';
import { PROVIDER_LABEL } from './providers';
import { PROVIDERS, type Connection, type ProviderId, type Repo } from './types';

/** Accounts, their repositories to import (with or without a lasting sync), the linked projects and conflicts. */
const { ctx, state } = defineProps<{
  ctx: PluginContext;
  state: ShallowRef<{
    connections: (Omit<Connection, 'token' | 'relay'> & { relayed: boolean })[];
    links: Links;
    busy?: Id;
    errors: Record<Id, string>;
  }>;
}>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const error = shallowRef('');
const run = async <T>(id: string, params?: unknown): Promise<T | undefined> => {
  error.value = '';
  const r = await ctx.commands.execute<T>(id, params);
  if (!r.ok) {
    error.value = r.error.message;
    return undefined;
  }
  return r.value;
};

const DEFAULT_URL: Record<ProviderId, string> = {
  github: 'https://github.com',
  gitlab: 'https://gitlab.com',
  bitbucket: 'https://bitbucket.org',
  jira: '',
};
const provider = shallowRef<ProviderId>('github');
const url = shallowRef(DEFAULT_URL.github);
const user = shallowRef('');
const token = shallowRef('');
/** Jira Cloud: a team-sync invite code, so calls go through the team's sync server. */
const relay = shallowRef('');
const providers = PROVIDERS.map((p) => ({ value: p, label: PROVIDER_LABEL[p] }));
const pick = (p: ProviderId) => {
  provider.value = p;
  url.value = DEFAULT_URL[p];
};
const needsUser = computed(() => provider.value === 'bitbucket' || provider.value === 'jira');
async function connect() {
  const id = await run<string>('issue-sync.connect', {
    provider: provider.value,
    url: url.value,
    user: user.value,
    token: token.value,
    relay: provider.value === 'jira' ? relay.value : '',
  });
  if (id) {
    token.value = '';
    user.value = '';
    relay.value = '';
    await showRepos(id);
  }
}

/** Repositories of the account shown, the filter, and whether an import keeps syncing. */
const shown = shallowRef<{ connectionId: string; repos: Repo[] }>();
const filter = shallowRef('');
const live = shallowRef(true);
const loading = shallowRef(false);
async function showRepos(connectionId: string) {
  loading.value = true;
  const repos = await run<Repo[]>('issue-sync.repos', { connectionId });
  loading.value = false;
  shown.value = repos ? { connectionId, repos } : undefined;
  filter.value = '';
}
const visibleRepos = computed(() => {
  const q = filter.value.trim().toLowerCase();
  return (shown.value?.repos ?? []).filter((r) => !q || r.name.toLowerCase().includes(q));
});
const linkedProject = (connectionId: string, repoId: string) =>
  Object.entries(state.value.links.projects).find(([, l]) => l.connectionId === connectionId && l.repo.id === repoId)?.[0];
const importing = shallowRef('');
async function importRepo(repo: Repo) {
  importing.value = repo.id;
  const projectId = await run<string>('issue-sync.import', { connectionId: shown.value!.connectionId, repo, live: live.value });
  importing.value = '';
  if (projectId) {
    ctx.ui.navigate(`/projects/${projectId}`);
  }
}

const linked = computed(() =>
  Object.entries(state.value.links.projects)
    .filter(([id]) => ws.value.projects[id])
    .map(([id, link]) => ({
      id,
      link,
      name: ws.value.projects[id]!.name,
      label: PROVIDER_LABEL[ws.value.projects[id]!.source?.app as ProviderId] ?? '',
      app: ws.value.projects[id]!.source?.app as ProviderId,
      relayed: !!state.value.connections.find((c) => c.id === link.connectionId)?.relayed,
      hook: link.hook ? hookUrl(link.hook) : '',
      conflicts: state.value.links.conflicts.filter((c) => state.value.links.tasks[c.taskId]?.projectId === id).length,
    })),
);
/** Instant updates: the project whose webhook panel is open and the invite code typed there. */
const hookOpen = shallowRef<Id>();
const hookServer = shallowRef('');
const { copy, copied } = useClipboard({ copiedDuring: 2000 });
async function turnHookOn(projectId: Id) {
  if (await run<string>('issue-sync.setHook', { projectId, on: true, server: hookServer.value })) {
    hookServer.value = '';
  }
}
const conflicts = computed(() =>
  state.value.links.conflicts.map((c) => ({
    ...c,
    mine: c.field === 'assignee' ? person(c.mine) : c.mine,
    theirs: c.field === 'assignee' ? person(c.theirs) : c.theirs,
    task: ws.value.tasks[c.taskId]?.name ?? '…',
    url: state.value.links.tasks[c.taskId]?.url,
  })),
);
/** A person of a service by their name here (the service's ids say nothing, a Jira account id least of all). */
function person(id: unknown) {
  const userId = Object.values(state.value.links.people ?? {}).find((p) => p[String(id)])?.[String(id)];
  return (userId && ws.value.users[userId]?.name) || id;
}
const show = (v: unknown) =>
  typeof v === 'boolean' ? t(v ? 'issue-sync.closed' : 'issue-sync.open') : Array.isArray(v) ? v.join(', ') || '–' : String(v || '–');
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString() : t('issue-sync.never'));
</script>

<template>
  <section class="mx-auto max-w-3xl px-6 py-8 max-sm:px-4" data-testid="issue-sync">
    <OvPageHeader :title="t('issue-sync.name')" :subtitle="t('issue-sync.intro')" />

    <section v-if="linked.length" class="mb-6 rounded-box border border-base-300 p-4" data-testid="issue-sync-linked">
      <div class="mb-3 flex flex-wrap items-center gap-2">
        <h2 class="flex-1 font-semibold">{{ t('issue-sync.linkedTitle') }}</h2>
        <OvButton
          size="sm"
          :disabled="!!state.value.busy || !linked.some((p) => p.link.live)"
          :data-tip="t('issue-sync.syncAllHint')"
          data-testid="issue-sync-all"
          @click="run('issue-sync.syncAll', {})"
          ><OvIcon name="repeat" />{{ t('issue-sync.syncAll') }}</OvButton
        >
      </div>
      <ul class="flex flex-col gap-3">
        <li v-for="p in linked" :key="p.id" class="flex flex-wrap items-center gap-2 text-sm">
          <OvButton
            variant="bare"
            :to="`/projects/${p.id}`"
            class="min-w-0 flex-1 truncate font-medium hover:underline max-sm:basis-full"
            >{{ p.name }}</OvButton
          >
          <OvChip color="cool-gray">{{ p.label }}</OvChip>
          <OvChip v-if="p.conflicts" color="orange">{{ t('issue-sync.conflictCount', { n: p.conflicts }) }}</OvChip>
          <span class="text-xs opacity-60">{{ t('issue-sync.lastSync', { when: when(p.link.syncedAt) }) }}</span>
          <OvToggle
            :model-value="p.link.live"
            :label="t('issue-sync.keepSyncing')"
            :data-testid="`issue-sync-live-${p.id}`"
            @update:model-value="(v: boolean) => run('issue-sync.setLive', { projectId: p.id, live: v })"
          />
          <OvButton size="xs" :disabled="state.value.busy === p.id" @click="run('issue-sync.sync', { projectId: p.id })"
            ><OvIcon name="repeat" />{{ state.value.busy === p.id ? t('issue-sync.syncing') : t('issue-sync.syncNow') }}</OvButton
          >
          <OvButton
            size="xs"
            variant="ghost"
            :aria-expanded="hookOpen === p.id"
            :data-testid="`issue-sync-hook-${p.id}`"
            @click="hookOpen = hookOpen === p.id ? undefined : p.id"
            ><OvIcon name="bell" />{{ p.hook ? t('issue-sync.instantOn') : t('issue-sync.instant') }}</OvButton
          >
          <OvButton size="xs" variant="ghost" @click="run('issue-sync.unlink', { projectId: p.id })">{{ t('issue-sync.unlink') }}</OvButton>
          <div v-if="hookOpen === p.id" class="flex w-full flex-col gap-2 rounded-box bg-base-200 p-3 text-xs">
            <template v-if="p.hook">
              <p>{{ t(`issue-sync.hookHint.${p.app}`) }}</p>
              <div class="flex flex-wrap gap-2">
                <OvInput
                  :model-value="p.hook"
                  readonly
                  size="sm"
                  class="min-w-0 flex-1 basis-64"
                  :aria-label="t('issue-sync.hookUrl')"
                  data-testid="issue-sync-hook-url"
                />
                <OvButton size="xs" @click="copy(p.hook)"
                  ><OvIcon :name="copied ? 'check' : 'copy'" />{{ copied ? t('issue-sync.copied') : t('issue-sync.copy') }}</OvButton
                >
                <OvButton size="xs" variant="ghost" @click="run('issue-sync.setHook', { projectId: p.id, on: false })">{{
                  t('issue-sync.hookOff')
                }}</OvButton>
              </div>
              <p v-if="!p.link.live" class="opacity-70">{{ t('issue-sync.hookPaused') }}</p>
            </template>
            <template v-else>
              <p>{{ t('issue-sync.hookIntro') }}</p>
              <div class="flex flex-wrap gap-2">
                <OvInput
                  v-if="!p.relayed"
                  v-model="hookServer"
                  size="sm"
                  autocomplete="off"
                  class="min-w-0 flex-1 basis-64"
                  :aria-label="t('issue-sync.hookServer')"
                  :placeholder="t('issue-sync.hookServer')"
                  data-testid="issue-sync-hook-server"
                />
                <OvButton size="xs" data-testid="issue-sync-hook-on" @click="turnHookOn(p.id)">{{ t('issue-sync.hookOn') }}</OvButton>
              </div>
            </template>
          </div>
          <p v-if="state.value.errors[p.id]" class="w-full text-xs text-error">{{ state.value.errors[p.id] }}</p>
        </li>
      </ul>
      <template v-if="conflicts.length">
        <h3 class="mt-5 mb-2 text-sm font-semibold">{{ t('issue-sync.conflictsTitle') }}</h3>
        <p class="mb-2 text-xs opacity-70">{{ t('issue-sync.conflictsHint') }}</p>
        <ul class="flex flex-col gap-2">
          <li v-for="c in conflicts" :key="`${c.taskId}:${c.field}`" class="rounded-box bg-base-200 p-3 text-sm">
            <p class="mb-1 font-medium">{{ c.task }} · {{ t(`issue-sync.field.${c.field}`) }}</p>
            <p class="truncate text-xs">
              <span class="opacity-60">{{ t('issue-sync.mine') }}:</span> {{ show(c.mine) }}
            </p>
            <p class="truncate text-xs">
              <span class="opacity-60">{{ t('issue-sync.theirs') }}:</span> {{ show(c.theirs) }}
            </p>
            <div class="mt-2 flex flex-wrap gap-2">
              <OvButton size="xs" @click="run('issue-sync.resolve', { taskId: c.taskId, field: c.field, take: 'mine' })">{{
                t('issue-sync.keepMine')
              }}</OvButton>
              <OvButton size="xs" @click="run('issue-sync.resolve', { taskId: c.taskId, field: c.field, take: 'theirs' })">{{
                t('issue-sync.takeTheirs')
              }}</OvButton>
              <OvButton v-if="c.url" size="xs" variant="ghost" :href="c.url" target="_blank" rel="noopener noreferrer"
                ><OvIcon name="external" />{{ t('issue-sync.openThere') }}</OvButton
              >
            </div>
          </li>
        </ul>
      </template>
    </section>

    <section class="mb-6 rounded-box border border-base-300 p-4">
      <h2 class="mb-3 font-semibold">{{ t('issue-sync.accountsTitle') }}</h2>
      <ul v-if="state.value.connections.length" class="mb-4 flex flex-col gap-2">
        <li v-for="c in state.value.connections" :key="c.id" class="flex flex-wrap items-center gap-2 text-sm">
          <OvChip color="cool-gray">{{ PROVIDER_LABEL[c.provider] }}</OvChip>
          <span class="min-w-0 flex-1 truncate opacity-70">{{ c.user || c.url }}</span>
          <OvChip v-if="c.relayed" color="cool-gray">{{ t('issue-sync.viaRelay') }}</OvChip>
          <OvButton size="xs" :data-testid="`issue-sync-repos-${c.provider}`" @click="showRepos(c.id)">{{
            t('issue-sync.showRepos')
          }}</OvButton>
          <OvButton size="xs" variant="ghost" @click="run('issue-sync.disconnect', { id: c.id })">{{
            t('issue-sync.disconnect')
          }}</OvButton>
        </li>
      </ul>
      <form class="flex flex-col gap-2" @submit.prevent="connect">
        <div class="flex flex-wrap gap-2">
          <OvSelect
            :model-value="provider"
            :options="providers"
            :label="t('issue-sync.provider')"
            data-testid="issue-sync-provider"
            @update:model-value="pick"
          />
          <OvInput
            v-model="url"
            class="min-w-0 flex-1 basis-48"
            :aria-label="t('issue-sync.url')"
            :placeholder="t(`issue-sync.urlHint.${provider}`)"
          />
        </div>
        <div class="flex flex-wrap gap-2">
          <OvInput
            v-if="needsUser"
            v-model="user"
            class="min-w-0 flex-1 basis-48"
            autocomplete="off"
            :aria-label="t(`issue-sync.user.${provider}`)"
            :placeholder="t(`issue-sync.user.${provider}`)"
          />
          <OvInput
            v-model="token"
            type="password"
            autocomplete="off"
            class="min-w-0 flex-1 basis-48"
            :aria-label="t('issue-sync.token')"
            :placeholder="t('issue-sync.token')"
            data-testid="issue-sync-token"
          />
          <OvInput
            v-if="provider === 'jira'"
            v-model="relay"
            type="password"
            autocomplete="off"
            class="min-w-0 flex-1 basis-48"
            :aria-label="t('issue-sync.relay')"
            :placeholder="t('issue-sync.relay')"
            data-testid="issue-sync-relay"
          />
          <OvButton variant="primary" type="submit" :disabled="!token || (needsUser && !user)" data-testid="issue-sync-connect">{{
            t('issue-sync.connect')
          }}</OvButton>
        </div>
        <p class="text-xs opacity-70">{{ t(`issue-sync.tokenHint.${provider}`) }}</p>
      </form>
    </section>

    <section v-if="shown || loading" class="mb-6 rounded-box border border-base-300 p-4" data-testid="issue-sync-repos">
      <h2 class="mb-1 font-semibold">{{ t('issue-sync.reposTitle') }}</h2>
      <p class="mb-3 text-sm opacity-70">{{ t('issue-sync.reposHint') }}</p>
      <div class="mb-3 flex flex-wrap items-center gap-3">
        <OvInput
          v-model="filter"
          type="search"
          size="sm"
          class="min-w-0 flex-1 basis-48"
          :aria-label="t('issue-sync.filter')"
          :placeholder="t('issue-sync.filter')"
        />
        <OvToggle v-model="live" :label="t('issue-sync.keepSyncingAfter')" data-testid="issue-sync-keep" />
      </div>
      <p v-if="loading" class="text-sm opacity-60">{{ t('issue-sync.loading') }}</p>
      <p v-else-if="!visibleRepos.length" class="text-sm opacity-60">{{ t('issue-sync.noRepos') }}</p>
      <ul class="flex flex-col divide-y divide-base-300">
        <li v-for="r in visibleRepos" :key="r.id" class="flex items-center gap-2 py-2 text-sm">
          <span class="min-w-0 flex-1 truncate">{{ r.name }}</span>
          <OvButton
            v-if="linkedProject(shown!.connectionId, r.id)"
            size="xs"
            variant="ghost"
            :to="`/projects/${linkedProject(shown!.connectionId, r.id)}`"
            >{{ t('issue-sync.openProject') }}</OvButton
          >
          <OvButton v-else size="xs" :disabled="!!importing" @click="importRepo(r)"
            ><OvIcon name="download" />{{ importing === r.id ? t('issue-sync.importing') : t('issue-sync.import') }}</OvButton
          >
        </li>
      </ul>
    </section>

    <p v-if="error" role="alert" class="mb-4 text-sm text-error">{{ error }}</p>
    <p class="flex items-start gap-1.5 text-xs opacity-60"><OvIcon name="lock" :size="13" class="mt-0.5" />{{ t('issue-sync.privacy') }}</p>
  </section>
</template>
