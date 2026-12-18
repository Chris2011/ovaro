<script setup lang="ts">
import { computed, shallowRef, watch, type ShallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Id, PluginContext, Workspace } from '@/plugin-api';
import { OvAvatar, OvButton, OvChip, OvIcon, OvInput, OvPageHeader, OvSelect, OvSkeletonRows, OvToggle } from '@/shared/ui';
import type { Links } from './engine';
import { PROVIDER_LABEL } from './providers';
import RepoRow from './RepoRow.vue';
import { PROVIDERS, type Connection, type ProviderId, type Repo } from './types';

/**
 * Accounts and their repositories: bring one to Ovaro and keep it in sync, per repository or all at once (the same
 * way the Asana page works); conflicts on top. A job shows on the button that started it; nothing moves meanwhile.
 */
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
  redmine: '',
  trello: 'https://trello.com',
};
const provider = shallowRef<ProviderId>('github');
const url = shallowRef(DEFAULT_URL.github);
const user = shallowRef('');
const token = shallowRef('');
const providers = PROVIDERS.map((p) => ({ value: p, label: PROVIDER_LABEL[p] }));
const pick = (p: ProviderId) => {
  provider.value = p;
  url.value = DEFAULT_URL[p];
};
const needsUser = computed(() => ['bitbucket', 'jira', 'trello'].includes(provider.value));
/** Trello hands out the token on a page of its own, for the API key typed in. */
const tokenPage = computed(() =>
  provider.value === 'trello' && user.value.trim()
    ? `https://trello.com/1/authorize?expiration=never&scope=read,write&response_type=token&name=Ovaro&key=${encodeURIComponent(user.value.trim())}`
    : '',
);
/** The form for one more account is open (without any account it always is). */
const adding = shallowRef(false);
async function connect() {
  const id = await run<string>('issue-sync.connect', {
    provider: provider.value,
    url: url.value,
    user: user.value,
    token: token.value,
  });
  if (id) {
    token.value = '';
    user.value = '';
    adding.value = false;
  }
}

/** The repositories of each account, loaded when the page opens; those that are projects already come first. */
const repos = shallowRef<Record<string, Repo[]>>({});
const loading = shallowRef(new Set<string>());
const projectOf = (connectionId: string, repoId: string): Id | undefined =>
  Object.entries(state.value.links.projects).find(
    ([id, l]) => l.connectionId === connectionId && l.repo.id === repoId && ws.value.projects[id],
  )?.[0];
async function loadRepos(connectionId: string) {
  loading.value = new Set(loading.value).add(connectionId);
  const list = await run<Repo[]>('issue-sync.repos', { connectionId });
  const linkedFirst = (r: Repo) => Number(!projectOf(connectionId, r.id));
  repos.value = { ...repos.value, [connectionId]: [...(list ?? [])].sort((a, b) => linkedFirst(a) - linkedFirst(b)) };
  const rest = new Set(loading.value);
  rest.delete(connectionId);
  loading.value = rest;
}
watch(
  () => state.value.connections.map((c) => c.id),
  (ids) => ids.filter((id) => !(id in repos.value) && !loading.value.has(id)).forEach((id) => void loadRepos(id)),
  { immediate: true },
);
const filter = shallowRef('');
const live = shallowRef(true);
const visible = (connectionId: string) => {
  const q = filter.value.trim().toLowerCase();
  return (repos.value[connectionId] ?? []).filter((r) => !q || r.name.toLowerCase().includes(q));
};
/** Linked projects whose repository no account here lists (the account was removed, say). */
const others = computed(() =>
  loading.value.size
    ? []
    : Object.entries(state.value.links.projects)
        .filter(([id, l]) => ws.value.projects[id] && !repos.value[l.connectionId]?.some((r) => r.id === l.repo.id))
        .map(([id, l]) => ({ id, repo: l.repo })),
);
const anyLive = computed(() => Object.entries(state.value.links.projects).some(([id, l]) => l.live && ws.value.projects[id]));

/** The jobs started here that still run: each shows on its own button. */
const jobs = shallowRef(new Set<string>());
async function job(key: string, work: () => Promise<unknown>) {
  if (jobs.value.has(key)) {
    return;
  }
  jobs.value = new Set(jobs.value).add(key);
  try {
    await work();
  } finally {
    const rest = new Set(jobs.value);
    rest.delete(key);
    jobs.value = rest;
  }
}
const sync = (projectId: Id) => job(projectId, () => run('issue-sync.sync', { projectId }));
const mirror = (connectionId: string, repo: Repo) => {
  const projectId = projectOf(connectionId, repo.id);
  return projectId
    ? sync(projectId)
    : job(`${connectionId}:${repo.id}`, () => run('issue-sync.import', { connectionId, repo, live: live.value }));
};
const working = (key: string, projectId?: Id) =>
  jobs.value.has(key) || (!!projectId && (jobs.value.has(projectId) || state.value.busy === projectId));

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
</script>

<template>
  <section class="mx-auto max-w-4xl px-6 py-8 max-sm:px-4" data-testid="issue-sync">
    <OvPageHeader :title="t('issue-sync.name')" :subtitle="t('issue-sync.intro')" />

    <section v-if="conflicts.length" class="mb-6 rounded-box border border-warning/60 bg-warning/5 p-4">
      <h2 class="mb-2 font-semibold">{{ t('issue-sync.conflictsTitle') }}</h2>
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
    </section>

    <section
      v-for="c in state.value.connections"
      :key="c.id"
      class="mb-4 flex flex-wrap items-center gap-3 rounded-box border border-base-300 bg-base-200 p-4"
      data-testid="issue-sync-account"
    >
      <OvAvatar :name="PROVIDER_LABEL[c.provider]" color="purple" size="md" />
      <div class="min-w-0 flex-1 basis-40">
        <p class="flex flex-wrap items-center gap-x-2">
          <span class="font-semibold">{{ PROVIDER_LABEL[c.provider] }}</span>
          <span class="flex items-center gap-1 text-xs text-success"
            ><OvIcon name="check-circle" :size="13" />{{ t('issue-sync.connected') }}</span
          >
        </p>
        <p class="truncate text-xs opacity-60">{{ c.user || c.url }}</p>
      </div>
      <OvChip v-if="c.relayed" color="cool-gray">{{ t('issue-sync.viaRelay') }}</OvChip>
      <OvButton size="sm" @click="run('issue-sync.disconnect', { id: c.id })">{{ t('issue-sync.disconnect') }}</OvButton>
    </section>

    <OvButton
      v-if="state.value.connections.length && !adding"
      size="sm"
      variant="ghost"
      class="mb-6"
      data-testid="issue-sync-add-account"
      @click="adding = true"
      ><OvIcon name="add" />{{ t('issue-sync.addAccount') }}</OvButton
    >
    <section v-else class="mb-6 rounded-box border border-base-300 p-4">
      <h2 class="mb-3 font-semibold">{{ t('issue-sync.accountsTitle') }}</h2>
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
          <OvButton variant="primary" type="submit" :disabled="!token || (needsUser && !user)" data-testid="issue-sync-connect">{{
            t('issue-sync.connect')
          }}</OvButton>
        </div>
        <p class="text-xs opacity-70">{{ t(`issue-sync.tokenHint.${provider}`) }}</p>
        <OvButton
          v-if="tokenPage"
          size="xs"
          class="self-start"
          :href="tokenPage"
          target="_blank"
          rel="noopener noreferrer"
          data-testid="issue-sync-token-page"
          ><OvIcon name="external" />{{ t('issue-sync.getToken') }}</OvButton
        >
      </form>
    </section>

    <p v-if="error" role="alert" class="mb-4 text-sm text-error">{{ error }}</p>

    <template v-if="state.value.connections.length">
      <h2 class="mb-1 font-semibold">{{ t('issue-sync.reposTitle') }}</h2>
      <p class="mb-3 text-sm opacity-70">{{ t('issue-sync.reposHint') }}</p>
      <div class="mb-4 flex flex-wrap items-center gap-3 rounded-box border border-base-300 p-3">
        <OvInput
          v-model="filter"
          type="search"
          size="sm"
          class="min-w-0 flex-1 basis-40"
          :aria-label="t('issue-sync.filter')"
          :placeholder="t('issue-sync.filter')"
        />
        <OvToggle v-model="live" :label="t('issue-sync.keepSyncingAfter')" data-testid="issue-sync-keep" />
        <OvButton
          size="sm"
          variant="primary"
          :loading="jobs.has('all')"
          :disabled="jobs.has('all') || !anyLive"
          :data-tip="t('issue-sync.syncAllHint')"
          data-testid="issue-sync-all"
          @click="job('all', () => run('issue-sync.syncAll', {}))"
          ><OvIcon v-if="!jobs.has('all')" name="repeat" />{{ t('issue-sync.syncAll') }}</OvButton
        >
      </div>
      <div v-for="c in state.value.connections" :key="c.id" class="mb-6" data-testid="issue-sync-repos">
        <h3 v-if="state.value.connections.length > 1" class="mb-2 text-sm font-semibold">
          {{ PROVIDER_LABEL[c.provider] }} <span class="font-normal opacity-60">{{ c.user || c.url }}</span>
        </h3>
        <OvSkeletonRows v-if="loading.has(c.id)" :rows="4" :label="t('issue-sync.loading')" class="rounded-box border border-base-300" />
        <ul v-else class="divide-y divide-base-300 rounded-box border border-base-300">
          <RepoRow
            v-for="r in visible(c.id)"
            :key="r.id"
            :ctx="ctx"
            :state="state"
            :repo="r"
            :project-id="projectOf(c.id, r.id)"
            :loading="working(`${c.id}:${r.id}`, projectOf(c.id, r.id))"
            @mirror="mirror(c.id, r)"
          />
          <li v-if="!visible(c.id).length" class="px-4 py-6 text-center text-sm opacity-60">{{ t('issue-sync.noRepos') }}</li>
        </ul>
      </div>
    </template>

    <template v-if="others.length">
      <h2 class="mb-1 font-semibold">{{ t('issue-sync.othersTitle') }}</h2>
      <p class="mb-3 text-sm opacity-70">{{ t('issue-sync.othersHint') }}</p>
      <ul class="mb-6 divide-y divide-base-300 rounded-box border border-base-300">
        <RepoRow
          v-for="o in others"
          :key="o.id"
          :ctx="ctx"
          :state="state"
          :repo="o.repo"
          :project-id="o.id"
          :loading="working(o.id, o.id)"
          @mirror="sync(o.id)"
        />
      </ul>
    </template>

    <p class="flex items-start gap-1.5 text-xs opacity-60"><OvIcon name="lock" :size="13" class="mt-0.5" />{{ t('issue-sync.privacy') }}</p>
  </section>
</template>
