<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { useServices } from '@/app/services';
import { fileOf, takeFiles } from '@/files/embeddedFiles';
import { OvButton, OvIcon, OvSelect } from '@/shared/ui';
import { useWorkspaceStore } from '@/workspace/workspaceStore';
import type { Workspace } from '@/workspace/types';
import { diffWorkspaces, readOvaroFile, type ImportSelection, type WorkspaceDiff } from './diff';
import { formats } from './formats';
import ImportDiff from './ImportDiff.vue';

/**
 * Import & export in one place: the whole workspace or one project in Ovaro format (with a comparison before an
 * import), other formats (CSV, JSON in the common work-management API shape, Trello, calendar) from the format plugins.
 */
const { t } = useI18n();
const { run, backend } = useServices();
const route = useRoute();
const store = useWorkspaceStore();
const projects = computed(() =>
  Object.values(store.ws.projects)
    .filter((p) => p.kind === 'project' && !p.archived)
    .map((p) => ({ value: p.id, label: p.name })),
);
const projectId = shallowRef(typeof route.query.project === 'string' ? route.query.project : (projects.value[0]?.value ?? ''));
const pending = shallowRef<{ incoming: Workspace; diff: WorkspaceDiff; fileName: string }>();
const message = shallowRef<{ kind: 'ok' | 'error'; text: string }>();
const projectFormats = computed(() => formats.filter((f) => f.write && f.scopes.includes('project') && f.id !== 'ovaro'));
const otherReaders = computed(() => formats.filter((f) => f.read && f.id !== 'ovaro'));

function pickFile(accept: string): Promise<File | undefined> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.addEventListener('change', () => resolve(input.files?.[0]));
    input.addEventListener('cancel', () => resolve(undefined));
    input.click();
  });
}

/** Reads an Ovaro file (workspace or project) and shows the comparison; `onlyProject` limits it to one project. */
async function compare(onlyProject?: string) {
  message.value = undefined;
  const file = await pickFile('.ovaro,.json');
  if (!file) {
    return;
  }
  // a file another format knows by its content (an Asana backup) goes to that format
  const data = { name: file.name, type: file.type, data: await file.arrayBuffer() };
  if (formats.some((f) => f.read && f.sniff?.(data))) {
    await run('data.import', { file });
    return;
  }
  try {
    const { incoming, projectIds } = readOvaroFile(JSON.parse(await file.text()));
    // a project file compares its project; a workspace file all projects, or only the chosen one
    const ids = projectIds ?? (onlyProject ? [onlyProject] : undefined);
    pending.value = { incoming, diff: diffWorkspaces(store.ws, incoming, ids), fileName: file.name };
  } catch (error) {
    message.value = {
      kind: 'error',
      text: t('data.badFile', { name: file.name, detail: error instanceof Error ? error.message : String(error) }),
    };
  }
}

async function apply(selection: ImportSelection) {
  const p = pending.value;
  if (!p) {
    return;
  }
  // files in the file go to the file storage first
  const taken = Object.fromEntries(Object.entries(p.incoming.attachments).filter(([, x]) => selection.take.includes(x.target.id)));
  for (const { id, url } of takeFiles(taken)) {
    const file = p.incoming.attachments[id]!;
    file.url = await backend.files.upload(store.ws.id, fileOf(url, file.name)).catch(() => undefined);
  }
  const r = await run<{ taken: number; removed: number }>('data.applyImport', { incoming: p.incoming, selection });
  pending.value = undefined;
  if (r.ok) {
    message.value = { kind: 'ok', text: t('data.applied', { taken: r.value.taken, removed: r.value.removed }) };
  }
}
</script>

<template>
  <section class="mx-auto max-w-4xl px-6 py-8" data-testid="data-page">
    <h1 class="mb-1 flex items-center gap-2 font-display text-2xl">
      <OvIcon name="download" :size="22" class="text-primary" />{{ t('data.title') }}
    </h1>
    <p class="mb-6 text-sm opacity-70">{{ t('data.intro') }}</p>
    <p
      v-if="message"
      :role="message.kind === 'error' ? 'alert' : 'status'"
      class="mb-4 rounded-box border p-3 text-sm"
      :class="message.kind === 'error' ? 'border-error/40 text-error' : 'border-success/40'"
    >
      {{ message.text }}
    </p>

    <template v-if="pending">
      <h2 class="mb-2 font-semibold">{{ t('data.compareTitle', { name: pending.fileName }) }}</h2>
      <ImportDiff :diff="pending.diff" @apply="apply" @cancel="pending = undefined" />
    </template>

    <template v-else>
      <section class="mb-6 rounded-box border border-base-300 p-5">
        <h2 class="mb-1 font-semibold">{{ t('data.allTitle') }}</h2>
        <p class="mb-3 text-sm opacity-70">{{ t('data.allHint') }}</p>
        <div class="flex flex-wrap gap-2">
          <OvButton variant="primary" data-testid="export-all" @click="run('data.exportAll')"
            ><OvIcon name="download" />{{ t('data.exportAll') }}</OvButton
          >
          <OvButton data-testid="import-all" @click="compare()"><OvIcon name="upload" />{{ t('data.importAll') }}</OvButton>
          <OvButton variant="ghost" @click="run('data.import', { formatId: 'ovaro' })"
            ><OvIcon name="layers" />{{ t('data.openAsNew') }}</OvButton
          >
        </div>
      </section>

      <section class="mb-6 rounded-box border border-base-300 p-5">
        <h2 class="mb-1 font-semibold">{{ t('data.projectTitle') }}</h2>
        <p class="mb-3 text-sm opacity-70">{{ t('data.projectHint') }}</p>
        <div class="flex flex-wrap items-center gap-2">
          <OvSelect v-model="projectId" :options="projects" :label="t('data.project')" />
          <OvButton :disabled="!projectId" data-testid="export-project" @click="run('data.exportProject', { projectId })"
            ><OvIcon name="download" />{{ t('data.exportProject') }}</OvButton
          >
          <OvButton
            v-for="f in projectFormats"
            :key="f.id"
            variant="ghost"
            :disabled="!projectId"
            @click="run('data.export', { formatId: f.id, projectId })"
          >
            <OvIcon name="download" />{{ t('data.exportAs', { format: t(f.name) }) }}
          </OvButton>
          <OvButton :disabled="!projectId" data-testid="import-project" @click="compare(projectId)"
            ><OvIcon name="upload" />{{ t('data.importProject') }}</OvButton
          >
        </div>
      </section>

      <section class="rounded-box border border-base-300 p-5">
        <h2 class="mb-1 font-semibold">{{ t('data.otherTitle') }}</h2>
        <p class="mb-3 text-sm opacity-70">{{ t('data.otherHint') }}</p>
        <div class="flex flex-wrap gap-2">
          <OvButton v-for="f in otherReaders" :key="f.id" variant="ghost" @click="run('data.import', { formatId: f.id })"
            ><OvIcon name="upload" />{{ t(f.name) }}</OvButton
          >
          <OvButton v-if="useServices().commands.has('asana-sync.open')" variant="ghost" @click="run('asana-sync.open')"
            ><OvIcon name="repeat" />{{ t('data.asana') }}</OvButton
          >
        </div>
      </section>
    </template>
  </section>
</template>
