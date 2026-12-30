<script setup lang="ts">
import { computed, onMounted, shallowRef, useTemplateRef, watch, type ShallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext, Workspace } from '@/plugin-api';
import { OvAvatar, OvButton, OvColorDot, OvEmpty, OvIcon, OvIconButton, OvInput, OvSelect, OvSkeletonRows, OvToggle } from '@/shared/ui';
import { toColor } from './plan';
import SyncChanges from './SyncChanges.vue';
import SyncConflicts from './SyncConflicts.vue';
import type { SyncReport } from './sync';
import type { Conflict } from './types';

interface RemoteRow {
  gid: string;
  name: string;
  color?: string | null;
  projectId?: string;
  syncedAt?: string;
}

/**
 * The sync's page: connect with a personal access token, choose the workspace, then mirror Asana projects into Ovaro
 * and keep them in sync (on demand or automatically); Ovaro projects without a link can be created in Asana.
 */
const { ctx, status } = defineProps<{
  ctx: PluginContext;
  status: ShallowRef<{ busy: boolean; projectId?: string; progress?: number; step?: string; report?: SyncReport; error?: string }>;
}>();
const { t, locale } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const token = shallowRef('');
const connection = shallowRef<{
  user?: { name: string; email?: string };
  workspaces: { gid: string; name: string }[];
  workspaceGid?: string;
  withComments: boolean;
  livePush: boolean;
  connected: boolean;
}>();
const remote = shallowRef<RemoteRow[]>([]);
const auto = shallowRef<Record<string, boolean>>({});
/** Whether a project mirrored now keeps syncing afterwards, or stays as imported. */
const keepSyncing = shallowRef(true);
const loading = shallowRef(false);
const error = shallowRef<string>();

async function load() {
  const c = await ctx.storage.get<{
    token: string;
    user?: { name: string; email?: string };
    workspaces: { gid: string; name: string }[];
    workspaceGid?: string;
    withComments?: boolean;
    livePush?: boolean;
  }>('connection', { token: '', workspaces: [] });
  connection.value = {
    user: c.user,
    workspaces: c.workspaces ?? [],
    workspaceGid: c.workspaceGid,
    withComments: c.withComments ?? true,
    livePush: c.livePush ?? true,
    connected: !!c.token,
  };
  const links = await ctx.storage.get<{ auto?: Record<string, boolean> }>(`links:${ws.value.id}`, {});
  auto.value = links.auto ?? {};
  if (c.token && c.workspaceGid) {
    loading.value = true;
    const r = await ctx.commands.execute<RemoteRow[]>('asana-sync.remoteProjects');
    loading.value = false;
    if (r.ok) {
      remote.value = r.value;
      error.value = undefined;
    } else {
      error.value = r.error.message;
    }
  }
}
onMounted(load);
// another workspace has other links
watch(
  () => ws.value.id,
  () => void load(),
);

/** The jobs started here that still run (a project's gid, `publish:<id>`, `all` …): each shows on its own button. */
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
/** This project syncs now: started here, or by itself. */
const syncing = (row: RemoteRow) =>
  jobs.value.has(row.gid) || (status.value.busy && !!row.projectId && status.value.projectId === row.projectId);

async function connect() {
  error.value = undefined;
  const r = await ctx.commands.execute('asana-sync.connect', { token: token.value });
  token.value = '';
  if (!r.ok) {
    error.value = r.error.message;
  }
  await load();
}
async function setWorkspace(gid: string) {
  await ctx.commands.execute('asana-sync.setOptions', { workspaceGid: gid });
  await load();
}
async function setComments(on: boolean) {
  await ctx.commands.execute('asana-sync.setOptions', { withComments: on });
  await load();
}
async function setLivePush(on: boolean) {
  await ctx.commands.execute('asana-sync.setOptions', { livePush: on });
  await load();
}
async function mirror(row: RemoteRow) {
  await (row.projectId
    ? ctx.commands.execute('asana-sync.sync', { projectId: row.projectId })
    : ctx.commands.execute('asana-sync.pull', { gid: row.gid, auto: keepSyncing.value }));
  await load();
}
async function syncAll() {
  const linked = remote.value.filter((r) => r.projectId && !ws.value.projects[r.projectId]?.source?.paused).length;
  const added = remote.value.filter((r) => !r.projectId).length;
  if (window.confirm(t('asana-sync.syncAllConfirm', { linked, added }))) {
    await ctx.commands.execute('asana-sync.syncAll', { auto: keepSyncing.value });
    await load();
  }
}
async function setAuto(projectId: string, on: boolean) {
  await ctx.commands.execute('asana-sync.setAuto', { projectId, on });
  await load();
}
async function publish(projectId: string, name: string) {
  if (window.confirm(t('asana-sync.publishConfirm', { name }))) {
    await ctx.commands.execute('asana-sync.publish', { projectId });
    await load();
  }
}

/** Field values from Asana's own project CSV export (the API hides custom fields from free plans). */
function importCsv() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.csv,text/csv';
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    const r = await ctx.commands.execute<{ fields: number; values: number; matched: number; unmatched: number }>(
      'asana-sync.importCsvFields',
      { csv: await file.text() },
    );
    error.value = r.ok ? undefined : r.error.message;
    status.value = r.ok ? { busy: false, step: t('asana-sync.csvDone', { ...r.value, name: file.name }) } : { busy: false };
  });
  input.click();
}

async function importFavorites() {
  const r = await ctx.commands.execute<number>('asana-sync.importFavorites');
  error.value = r.ok ? undefined : r.error.message;
  status.value = r.ok ? { busy: false, step: t('asana-sync.favoritesDone', { n: r.value }) } : { busy: false };
}

/** Projects here that sync with Asana – also while no token is there (after a restored backup, say). */
const linkedHere = computed(
  () => Object.values(ws.value.projects).filter((p) => p.kind === 'project' && p.source?.app === 'asana' && !p.source.paused).length,
);
const linkedRemote = computed(() => remote.value.filter((r) => r.projectId).length);
const syncOn = computed(() => remote.value.filter((r) => r.projectId && auto.value[r.projectId]).length);
const linkedIds = computed(() => new Set(remote.value.map((r) => r.projectId).filter(Boolean)));
const localOnly = computed(() =>
  Object.values(ws.value.projects).filter((p) => p.kind === 'project' && !p.archived && !linkedIds.value.has(p.id)),
);
const workspaceOptions = computed(() => (connection.value?.workspaces ?? []).map((w) => ({ value: w.gid, label: w.name })));
const when = (iso?: string) =>
  iso ? new Date(iso).toLocaleString(locale.value, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '–';
const report = computed(() => status.value.report);
const failure = computed(() => status.value.error ?? error.value);
/** What the last job said: an error, a word of its own, or what the sync brought and sent. */
const message = computed(() => {
  const r = report.value;
  return (
    failure.value ||
    status.value.step ||
    (r &&
      t('asana-sync.report', {
        created: r.pulled?.created ?? 0,
        updated: r.pulled?.updated ?? 0,
        removed: r.removed,
        pushedNew: r.pushed.created,
        pushedChanged: r.pushed.updated,
        comments: r.pushed.comments,
      }))
  );
});
/** Conflicts a sync found while the page is open: offered in the message, so the list above does not push the page down. */
const conflictsBox = useTemplateRef('conflictsBox');
const newConflicts = shallowRef(0);
watch(
  () => status.value.busy,
  async (busy) => {
    if (!busy && conflictsBox.value) {
      const r = await ctx.commands.execute<Conflict[]>('asana-sync.conflicts');
      const open = r.ok ? r.value.filter((c) => !c.kept).length : 0;
      newConflicts.value = open > (conflictsBox.value?.count ?? 0) ? open : 0;
    }
  },
);
async function showConflicts() {
  await conflictsBox.value?.load();
  closeMessage();
  (conflictsBox.value?.$el as HTMLElement | undefined)?.scrollIntoView({ block: 'center' });
}
function closeMessage() {
  status.value = { busy: false };
  error.value = undefined;
  newConflicts.value = 0;
}
const busyName = computed(() => ws.value.projects[status.value.projectId ?? '']?.name);
</script>

<template>
  <section class="mx-auto max-w-4xl px-6 py-8" data-testid="asana-sync">
    <h1 class="mb-1 flex items-center gap-2 font-display text-2xl">
      <OvIcon name="repeat" :size="22" class="text-primary" />{{ t('asana-sync.name') }}
    </h1>
    <p class="mb-6 text-sm opacity-70">{{ t('asana-sync.intro') }}</p>

    <section v-if="connection && !connection.connected" class="rounded-box border border-base-300 p-5">
      <h2 class="mb-2 font-semibold">{{ t('asana-sync.connectTitle') }}</h2>
      <p v-if="linkedHere" class="mb-3 text-sm text-info" data-testid="asana-linked-here">
        {{ t('asana-sync.linkedHere', { n: linkedHere }, linkedHere) }}
      </p>
      <ol class="mb-3 list-decimal pl-5 text-sm opacity-80">
        <li>{{ t('asana-sync.step1') }}</li>
        <li>{{ t('asana-sync.step2') }}</li>
        <li>{{ t('asana-sync.step3') }}</li>
      </ol>
      <OvButton href="https://app.asana.com/0/my-apps" target="_blank" rel="noopener noreferrer" size="sm" variant="ghost" class="mb-3"
        ><OvIcon name="external" />{{ t('asana-sync.openTokens') }}</OvButton
      >
      <form class="flex flex-wrap gap-2" @submit.prevent="connect">
        <OvInput
          v-model="token"
          type="password"
          class="max-w-md"
          autocomplete="off"
          :placeholder="t('asana-sync.tokenPlaceholder')"
          :aria-label="t('asana-sync.token')"
          data-testid="asana-token"
        />
        <OvButton variant="primary" :disabled="!token.trim()" data-testid="asana-connect" @click="connect">{{
          t('asana-sync.connect')
        }}</OvButton>
      </form>
      <p class="mt-2 flex items-start gap-1.5 text-xs opacity-70">
        <OvIcon name="lock" :size="13" class="mt-0.5" />{{ t('asana-sync.tokenNote') }}
      </p>
    </section>

    <template v-else-if="connection">
      <section
        class="mb-6 rounded-box border border-base-300 bg-base-200"
        :aria-label="t('asana-sync.connection')"
        data-testid="asana-connection"
      >
        <div class="flex items-center gap-3 p-4">
          <OvAvatar :name="connection.user?.name" color="purple" size="md" />
          <div class="min-w-0 flex-1">
            <p class="flex flex-wrap items-center gap-x-2">
              <span class="truncate font-semibold">{{ connection.user?.name }}</span>
              <span class="flex items-center gap-1 text-xs text-success"
                ><OvIcon name="check-circle" :size="13" />{{ t('asana-sync.connected') }}</span
              >
            </p>
            <p class="truncate text-xs opacity-60">{{ connection.user?.email }}</p>
          </div>
          <OvButton size="sm" @click="ctx.commands.execute('asana-sync.disconnect').then(load)">{{ t('asana-sync.disconnect') }}</OvButton>
        </div>
        <div class="divide-y divide-base-300 border-t border-base-300 px-4">
          <div class="flex items-center justify-between gap-3 py-3 text-sm">
            {{ t('asana-sync.workspace') }}
            <OvSelect
              :model-value="connection.workspaceGid ?? ''"
              size="sm"
              :options="workspaceOptions"
              :label="t('asana-sync.workspace')"
              @update:model-value="setWorkspace"
            />
          </div>
          <div class="py-3">
            <OvToggle
              class="w-full flex-row-reverse justify-between"
              :model-value="connection.withComments"
              :label="t('asana-sync.withComments')"
              @update:model-value="setComments"
            />
            <p class="mt-0.5 pr-14 text-xs opacity-60">{{ t('asana-sync.withCommentsHint') }}</p>
          </div>
          <div class="py-3">
            <OvToggle
              class="w-full flex-row-reverse justify-between"
              :model-value="connection.livePush"
              :label="t('asana-sync.livePush')"
              data-testid="asana-live-push"
              @update:model-value="setLivePush"
            />
            <p class="mt-0.5 pr-14 text-xs opacity-60">{{ t('asana-sync.livePushHint') }}</p>
          </div>
        </div>
      </section>

      <SyncConflicts ref="conflictsBox" :ctx="ctx" />

      <div class="mb-2 flex flex-wrap items-center gap-2">
        <h2 class="font-semibold">{{ t('asana-sync.remoteProjects') }}</h2>
        <span v-if="remote.length" class="text-sm opacity-70 tabular-nums" data-testid="asana-project-count">{{
          t('asana-sync.projectCount', { linked: linkedRemote, on: syncOn, total: remote.length }, remote.length)
        }}</span>
        <OvButton
          size="sm"
          class="ml-auto"
          :loading="jobs.has('backup')"
          data-testid="asana-backup"
          @click="job('backup', () => ctx.commands.execute('asana-sync.backup'))"
        >
          <OvIcon v-if="!jobs.has('backup')" name="download" />{{ t('asana-sync.backup') }}
        </OvButton>
      </div>
      <p class="mb-3 text-xs opacity-60">{{ t('asana-sync.backupHint') }}</p>
      <div class="mb-4 flex flex-wrap items-center gap-3 rounded-box border border-base-300 p-3">
        <p class="min-w-0 flex-1 basis-72 text-xs opacity-70">{{ t('asana-sync.syncAllHint') }}</p>
        <OvToggle v-model="keepSyncing" :label="t('asana-sync.keepSyncing')" data-testid="asana-keep-syncing" />
        <OvButton
          size="sm"
          variant="primary"
          :loading="jobs.has('all')"
          :disabled="jobs.has('all') || !remote.length"
          data-testid="asana-sync-all"
          @click="job('all', syncAll)"
          ><OvIcon v-if="!jobs.has('all')" name="repeat" />{{ t('asana-sync.syncAll') }}</OvButton
        >
      </div>
      <div class="mb-4 flex flex-wrap items-center gap-2 rounded-box border border-base-300 p-3">
        <p class="min-w-0 flex-1 basis-72 text-xs opacity-70">{{ t('asana-sync.csvHint') }}</p>
        <OvButton size="sm" data-testid="asana-csv-fields" @click="importCsv"
          ><OvIcon name="upload" />{{ t('asana-sync.csvFields') }}</OvButton
        >
      </div>
      <div class="mb-4 flex flex-wrap items-center gap-2 rounded-box border border-base-300 p-3">
        <p class="min-w-0 flex-1 basis-72 text-xs opacity-70">{{ t('asana-sync.favoritesHint') }}</p>
        <OvButton size="sm" :loading="jobs.has('favorites')" data-testid="asana-favorites" @click="job('favorites', importFavorites)"
          ><OvIcon v-if="!jobs.has('favorites')" name="star" />{{ t('asana-sync.favorites') }}</OvButton
        >
      </div>
      <OvSkeletonRows
        v-if="loading && !remote.length"
        :rows="4"
        :label="t('asana-sync.loading')"
        class="rounded-box border border-base-300"
      />
      <ul v-else class="divide-y divide-base-300 rounded-box border border-base-300">
        <li v-for="row in remote" :key="row.gid" class="flex flex-wrap items-center gap-3 px-4 py-2.5" :data-testid="`remote-${row.gid}`">
          <OvColorDot :color="toColor(row.color)" />
          <!-- on a phone the name has its line, then the button, then what only linked projects have: the button stays put -->
          <span class="min-w-0 flex-1 max-sm:basis-[calc(100%-2rem)]">
            <span class="block truncate font-medium">{{ row.name }}</span>
            <span class="block truncate text-xs opacity-60">{{
              row.projectId ? t('asana-sync.linked', { when: when(row.syncedAt) }) : t('asana-sync.notLinked')
            }}</span>
          </span>
          <OvToggle
            v-if="row.projectId"
            class="max-sm:order-1"
            :model-value="!!auto[row.projectId]"
            :label="t('asana-sync.auto')"
            @update:model-value="(on: boolean) => setAuto(row.projectId!, on)"
          />
          <OvButton v-if="row.projectId" size="sm" variant="ghost" class="max-sm:order-1" :to="`/projects/${row.projectId}`">{{
            t('asana-sync.open')
          }}</OvButton>
          <OvButton
            size="sm"
            :variant="row.projectId ? 'default' : 'primary'"
            :loading="syncing(row)"
            :data-testid="`mirror-${row.gid}`"
            @click="job(row.gid, () => mirror(row))"
          >
            <OvIcon v-if="!syncing(row)" name="repeat" />{{ row.projectId ? t('asana-sync.syncNow') : t('asana-sync.mirror') }}
          </OvButton>
        </li>
        <li v-if="!remote.length && !loading" class="px-4 py-6 text-center text-sm opacity-60">{{ t('asana-sync.noProjects') }}</li>
      </ul>

      <h2 class="mt-8 mb-1 font-semibold">{{ t('asana-sync.localProjects') }}</h2>
      <p class="mb-2 text-sm opacity-70">{{ t('asana-sync.localHint') }}</p>
      <ul class="divide-y divide-base-300 rounded-box border border-base-300">
        <li v-for="p in localOnly" :key="p.id" class="flex items-center gap-3 px-4 py-2.5">
          <OvColorDot :color="p.color" />
          <span class="flex-1 truncate">{{ p.name }}</span>
          <OvButton
            size="sm"
            variant="ghost"
            :loading="jobs.has(`publish:${p.id}`)"
            @click="job(`publish:${p.id}`, () => publish(p.id, p.name))"
            ><OvIcon v-if="!jobs.has(`publish:${p.id}`)" name="upload" />{{ t('asana-sync.publish') }}</OvButton
          >
        </li>
      </ul>
      <OvEmpty v-if="!localOnly.length" icon="check-circle" :title="t('asana-sync.allLinked')" />
    </template>

    <!-- messages float over the page and take no room in it: nothing moves under the mouse while a sync runs -->
    <div class="sticky bottom-24 z-20 h-0 max-sm:bottom-36">
      <div
        v-if="status.value.busy || message || newConflicts"
        class="absolute bottom-0 left-0 flex max-h-[50vh] w-full max-w-xl items-start gap-2 overflow-y-auto rounded-box border bg-base-100 p-3 text-sm shadow-xl"
        :class="failure && !status.value.busy ? 'border-error' : status.value.busy ? 'border-primary' : 'border-success'"
        data-testid="asana-message"
      >
        <div class="min-w-0 flex-1" :role="failure && !status.value.busy ? 'alert' : 'status'">
          <template v-if="status.value.busy">
            <strong v-if="busyName" class="font-semibold">{{ busyName }}: </strong
            >{{ status.value.step || t('asana-sync.busy', { n: status.value.progress ?? 0 }) }}
          </template>
          <p v-else-if="message" :class="failure && 'text-error'">{{ message }}</p>
          <OvButton
            v-if="newConflicts"
            variant="bare"
            class="mt-1 text-warning underline"
            data-testid="asana-show-conflicts"
            @click="showConflicts"
            >{{ t('asana-sync.conflictsWaiting', { n: newConflicts }) }}</OvButton
          >
          <SyncChanges v-if="report && !status.value.busy" class="mt-2" :changes="report.changes" />
        </div>
        <OvIconButton v-if="!status.value.busy" size="xs" :label="t('asana-sync.closeMessage')" @click="closeMessage"
          ><OvIcon name="close"
        /></OvIconButton>
      </div>
    </div>
  </section>
</template>
