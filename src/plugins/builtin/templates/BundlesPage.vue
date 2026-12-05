<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { ProjectPicker, type Bundle, type PluginContext, type Workspace } from '@/plugin-api';
import { OvButton, OvColorDot, OvEmpty, OvIcon, OvIconButton, OvInput, OvPageHeader, OvSelect } from '@/shared/ui';

/** Bundles: make one from a project, apply it to more projects, update all of them from one, take one out, delete. */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const bundles = computed(() => Object.values(ws.value.bundles ?? {}).sort((a, b) => a.name.localeCompare(b.name)));
const run = (id: string, params: unknown) => ctx.commands.execute(id, params);

const name = shallowRef('');
const source = shallowRef('');
const projectOptions = computed(() => [
  { value: '', label: t('templates.bundles.fromProject') },
  ...Object.values(ws.value.projects)
    .filter((p) => p.kind === 'project' && !p.archived)
    .map((p) => ({ value: p.id, label: p.name })),
]);
async function create() {
  const r = await run('bundle.create', { projectId: source.value, name: name.value });
  if (r.ok) {
    name.value = '';
    source.value = '';
  }
}
const updateOptions = (b: Bundle) => [
  { value: '', label: t('templates.bundles.updateFrom') },
  ...b.projectIds.map((id) => ({ value: id, label: ws.value.projects[id]?.name ?? id })),
];
function remove(b: Bundle) {
  if (window.confirm(t('templates.bundles.confirmDelete', { name: b.name }))) {
    void run('bundle.delete', { id: b.id });
  }
}
</script>

<template>
  <section class="mx-auto max-w-4xl px-6 py-6" data-testid="bundles-page">
    <OvPageHeader :title="t('templates.bundles.title')" :subtitle="t('templates.bundles.intro')" />
    <form class="mb-6 flex flex-wrap items-center gap-2 rounded-box border border-base-300 p-3" @submit.prevent="create">
      <OvSelect v-model="source" :options="projectOptions" :label="t('templates.bundles.fromProject')" data-testid="bundle-source" />
      <OvInput
        v-model="name"
        class="max-w-60"
        :placeholder="t('templates.bundles.name')"
        :aria-label="t('templates.bundles.name')"
        data-testid="bundle-name"
      />
      <OvButton variant="primary" :disabled="!source" data-testid="bundle-create" @click="create">
        <OvIcon name="add" />{{ t('templates.bundles.create') }}
      </OvButton>
    </form>
    <OvEmpty v-if="!bundles.length" icon="briefcase" :title="t('templates.bundles.none')" />
    <ul class="flex flex-col gap-3">
      <li v-for="b in bundles" :key="b.id" class="rounded-box border border-base-300 p-4" data-testid="bundle">
        <div class="flex flex-wrap items-center gap-2">
          <OvIcon name="briefcase" class="text-primary" />
          <h2 class="font-semibold">{{ b.name }}</h2>
          <span class="text-xs opacity-60">{{
            t('templates.bundles.counts', { fields: b.fieldIds.length, sections: b.sections.length, rules: b.rules.length })
          }}</span>
          <OvIconButton size="sm" class="ml-auto" :label="t('templates.bundles.delete')" @click="remove(b)"
            ><OvIcon name="delete"
          /></OvIconButton>
        </div>
        <div class="mt-3 flex flex-wrap items-center gap-2">
          <span class="text-xs opacity-60">{{ t('templates.bundles.projects') }}</span>
          <span
            v-for="id in b.projectIds"
            :key="id"
            class="group flex items-center gap-1.5 rounded-full bg-base-200 py-0.5 pr-1 pl-2 text-sm"
          >
            <OvColorDot :color="ws.projects[id]?.color ?? 'none'" />{{ ws.projects[id]?.name ?? id }}
            <OvIconButton
              size="xs"
              :label="t('templates.bundles.detach', { name: ws.projects[id]?.name ?? id })"
              @click="run('bundle.detach', { id: b.id, projectId: id })"
              ><OvIcon name="close" :size="12"
            /></OvIconButton>
          </span>
          <ProjectPicker
            :label="t('templates.bundles.applyTo')"
            :exclude="b.projectIds"
            @pick="(projectId) => run('bundle.apply', { id: b.id, projectId })"
          >
            <template #trigger="{ toggle }">
              <OvButton size="xs" variant="ghost" data-testid="bundle-apply" @click.stop="toggle"
                ><OvIcon name="add" />{{ t('templates.bundles.applyTo') }}</OvButton
              >
            </template>
          </ProjectPicker>
          <OvSelect
            :key="b.projectIds.join()"
            class="ml-auto"
            size="sm"
            model-value=""
            :options="updateOptions(b)"
            :label="t('templates.bundles.updateFrom')"
            data-testid="bundle-update-from"
            @update:model-value="(fromProjectId: string) => fromProjectId && run('bundle.update', { id: b.id, fromProjectId })"
          />
        </div>
      </li>
    </ul>
  </section>
</template>
