<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { parseCsv, type PluginContext, type Workspace } from '@/plugin-api';
import { OvButton, OvEmpty, OvIcon, OvInput, OvPageHeader, OvSegmentedControl, OvSelect } from '@/shared/ui';
import { buildFragment, guessMapping, TARGETS, type ColumnMap, type Target } from './csv';
import { pending } from './pending';

/**
 * Import page for a CSV file: each column maps to a task field, a custom field (new or existing) or nothing; the
 * first 10 rows show what comes in; the rows go into a new project or an existing one.
 */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const header = computed(() => pending.value?.rows[0] ?? []);
const rows = computed(() => pending.value?.rows.slice(1) ?? []);
const mapping = shallowRef<ColumnMap[]>([]);
const mode = shallowRef<'new' | 'existing'>('new');
const projectName = shallowRef('');
const projectId = shallowRef('');
const busy = shallowRef(false);

watch(
  pending,
  (file) => {
    mapping.value = file?.rows[0] ? guessMapping(file.rows[0], ws.value) : [];
    projectName.value = file?.name.replace(/\.[^.]+$/, '') ?? '';
    projectId.value = file?.projectId ?? '';
    mode.value = file?.projectId ? 'existing' : 'new';
  },
  { immediate: true },
);

const projects = computed(() =>
  Object.values(ws.value.projects)
    .filter((p) => p.kind === 'project' && !p.archived)
    .map((p) => ({ value: p.id, label: p.name })),
);
const targetOptions = computed(() => TARGETS.map((x) => ({ value: x, label: t(`format-csv.targets.${x}`) })));
const fieldOptions = computed(() => [
  { value: '', label: t('format-csv.newField') },
  ...Object.values(ws.value.customFields)
    .filter((f) => f.type !== 'formula' && f.type !== 'reference')
    .map((f) => ({ value: f.id, label: f.name })),
]);
const modes = computed(() => [
  { value: 'new' as const, label: t('format-csv.newProject') },
  { value: 'existing' as const, label: t('format-csv.existingProject') },
]);
const sample = (i: number) => rows.value.find((r) => r[i]?.trim())?.[i] ?? '';
const canImport = computed(
  () => mapping.value.some((m) => m.target === 'name') && (mode.value === 'new' ? !!projectName.value.trim() : !!projectId.value),
);

function setTarget(i: number, target: Target) {
  mapping.value = mapping.value.map((m, j) => (j === i ? { target } : m));
}
function setField(i: number, fieldId: string) {
  mapping.value = mapping.value.map((m, j) => (j === i ? { target: 'field', ...(fieldId ? { fieldId } : {}) } : m));
}

async function choose(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (file) {
    pending.value = { name: file.name, rows: parseCsv(new TextDecoder().decode(await file.arrayBuffer())) };
  }
}

function cancel() {
  pending.value = undefined;
}

async function runImport() {
  busy.value = true;
  const target = mode.value === 'existing' ? { projectId: projectId.value, projectName: '' } : { projectName: projectName.value };
  const { fragment, projectId: id } = buildFragment(ws.value, header.value, rows.value, mapping.value, target);
  const result = await ctx.commands.execute<string[]>('format-csv.apply', { fragment, projectId: id });
  busy.value = false;
  if (!result.ok) {
    ctx.ui.toast({ kind: 'error', text: result.error.message });
    return;
  }
  pending.value = undefined;
  ctx.ui.toast({ kind: 'success', text: 'format-csv.imported', params: { n: result.value.length } });
  await ctx.ui.navigate(`/projects/${id}`);
}
</script>

<template>
  <section class="mx-auto max-w-6xl px-6 py-8" data-testid="csv-import">
    <OvPageHeader :title="t('format-csv.import')" :subtitle="pending?.name" />
    <OvEmpty v-if="!pending" icon="upload" :title="t('format-csv.noFile')" :text="t('format-csv.noFileText')">
      <OvInput type="file" accept=".csv,.tsv,.txt" :aria-label="t('format-csv.chooseFile')" class="mt-2 max-w-xs" @change="choose" />
    </OvEmpty>
    <template v-else>
      <h2 class="mb-2 font-semibold">{{ t('format-csv.target') }}</h2>
      <div class="mb-6 flex flex-wrap items-center gap-3">
        <OvSegmentedControl v-model="mode" :options="modes" :label="t('format-csv.target')" />
        <div class="w-72">
          <OvInput
            v-if="mode === 'new'"
            v-model="projectName"
            :aria-label="t('format-csv.projectName')"
            :placeholder="t('format-csv.projectName')"
            data-testid="csv-project-name"
          />
          <OvSelect
            v-else
            v-model="projectId"
            :options="[{ value: '', label: t('format-csv.chooseProject') }, ...projects]"
            :label="t('format-csv.chooseProject')"
          />
        </div>
      </div>

      <h2 class="mb-2 font-semibold">{{ t('format-csv.columns') }}</h2>
      <div class="mb-6 overflow-x-auto rounded-box border border-base-300">
        <table class="w-full text-sm">
          <thead class="bg-base-200 text-left">
            <tr>
              <th class="px-3 py-2">{{ t('format-csv.column') }}</th>
              <th class="px-3 py-2">{{ t('format-csv.example') }}</th>
              <th class="px-3 py-2">{{ t('format-csv.importAs') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(h, i) in header" :key="i" class="border-t border-base-200">
              <td class="px-3 py-1.5 font-medium">{{ h || `#${i + 1}` }}</td>
              <td class="max-w-56 truncate px-3 py-1.5 opacity-70">{{ sample(i) }}</td>
              <td class="flex flex-wrap gap-2 px-3 py-1.5">
                <div class="w-48">
                  <OvSelect
                    :model-value="mapping[i]?.target ?? 'ignore'"
                    :options="targetOptions"
                    :label="t('format-csv.importAs')"
                    size="sm"
                    @update:model-value="setTarget(i, $event)"
                  />
                </div>
                <div v-if="mapping[i]?.target === 'field'" class="w-48">
                  <OvSelect
                    :model-value="mapping[i]?.fieldId ?? ''"
                    :options="fieldOptions"
                    :label="t('format-csv.targets.field')"
                    size="sm"
                    @update:model-value="setField(i, $event)"
                  />
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2 class="mb-2 font-semibold">{{ t('format-csv.preview', { n: Math.min(10, rows.length), total: rows.length }) }}</h2>
      <div class="mb-6 overflow-x-auto rounded-box border border-base-300">
        <table class="w-full text-sm">
          <thead class="bg-base-200 text-left">
            <tr>
              <th
                v-for="(h, i) in header"
                :key="i"
                class="px-3 py-2 whitespace-nowrap"
                :class="{ 'opacity-40': mapping[i]?.target === 'ignore' }"
              >
                {{ h
                }}<span class="block text-xs font-normal opacity-60">{{ t(`format-csv.targets.${mapping[i]?.target ?? 'ignore'}`) }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(r, ri) in rows.slice(0, 10)" :key="ri" class="border-t border-base-200">
              <td
                v-for="(_h, i) in header"
                :key="i"
                class="max-w-48 truncate px-3 py-1.5"
                :class="{ 'opacity-40': mapping[i]?.target === 'ignore' }"
              >
                {{ r[i] }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="!mapping.some((m) => m.target === 'name')" class="mb-3 flex items-center gap-1.5 text-sm">
        <OvIcon name="flag" />{{ t('format-csv.needName') }}
      </p>
      <div class="flex gap-2">
        <OvButton variant="primary" :disabled="!canImport || busy" data-testid="csv-import-run" @click="runImport"
          ><OvIcon name="upload" />{{ t('format-csv.run', { n: rows.length }) }}</OvButton
        >
        <OvButton variant="ghost" @click="cancel">{{ t('format-csv.cancel') }}</OvButton>
      </div>
    </template>
  </section>
</template>
