<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { CustomField, PluginContext, Workspace } from '@/plugin-api';
import { OvBadge, OvButton, OvChip, OvEmpty, OvIcon, OvIconButton, OvPageHeader, OvSelect } from '@/shared/ui';
import FieldDialog from './FieldDialog.vue';

/** The field library: every custom field with its type, options and projects; create, edit, delete, add to a project. */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const fields = computed(() => Object.values(ws.value.customFields).sort((a, b) => a.name.localeCompare(b.name)));
const projects = computed(() => Object.values(ws.value.projects).filter((p) => p.kind === 'project' && !p.archived));
const usedIn = (f: CustomField) => projects.value.filter((p) => p.customFieldIds.includes(f.id));
const addable = (f: CustomField) => [
  { value: '', label: t('templates.addToProject') },
  ...projects.value.filter((p) => !p.customFieldIds.includes(f.id)).map((p) => ({ value: p.id, label: p.name })),
];

const editing = shallowRef('');
const open = shallowRef(false);
const edit = (id = '') => ((editing.value = id), (open.value = true));
async function addTo(f: CustomField, projectId: string) {
  if (projectId) {
    const r = await ctx.commands.execute('project.addField', { id: projectId, fieldId: f.id });
    ctx.ui.toast(
      r.ok
        ? {
            kind: 'success',
            text: 'templates.addedToProject',
            params: { field: f.name, project: ws.value.projects[projectId]?.name ?? '' },
          }
        : { kind: 'error', text: r.error.message },
    );
  }
}
</script>

<template>
  <section class="mx-auto max-w-5xl px-6 py-8">
    <OvPageHeader :title="t('templates.fieldsTitle')" :subtitle="t('templates.fieldsSubtitle')" />
    <OvButton class="mb-5" variant="primary" data-testid="field-new" @click="edit()"
      ><OvIcon name="add" />{{ t('templates.newField') }}</OvButton
    >
    <ul v-if="fields.length" class="flex flex-col divide-y divide-base-300 rounded-box border border-base-300" data-testid="field-list">
      <li v-for="f in fields" :key="f.id" class="flex flex-wrap items-center gap-3 px-4 py-3">
        <OvIcon name="field" class="text-primary" />
        <div class="min-w-0 flex-1">
          <p class="flex items-center gap-2 font-medium">
            {{ f.name }}
            <OvBadge>{{ t(`templates.types.${f.type}`) }}</OvBadge>
            <OvBadge :tone="f.scope === 'library' ? 'primary' : 'neutral'">{{ t(`templates.scope.${f.scope}`) }}</OvBadge>
          </p>
          <p v-if="f.options.length" class="mt-1 flex flex-wrap gap-1">
            <OvChip v-for="o in f.options" :key="o.id" :color="o.color">{{ o.name }}</OvChip>
          </p>
          <p v-if="f.formula" class="mt-1 font-mono text-xs opacity-70">{{ f.formula }}</p>
          <p class="mt-1 text-xs opacity-60">
            {{
              usedIn(f).length
                ? t('templates.usedIn', {
                    projects: usedIn(f)
                      .map((p) => p.name)
                      .join(', '),
                  })
                : t('templates.unused')
            }}
          </p>
        </div>
        <OvSelect
          :key="usedIn(f).length"
          size="sm"
          model-value=""
          :options="addable(f)"
          :label="t('templates.addToProject')"
          @update:model-value="(v) => addTo(f, v)"
        />
        <OvIconButton size="sm" :label="t('templates.edit')" @click="edit(f.id)"><OvIcon name="edit" /></OvIconButton>
        <OvIconButton size="sm" :label="t('templates.delete')" @click="ctx.commands.execute('field.delete', { id: f.id })"
          ><OvIcon name="delete"
        /></OvIconButton>
      </li>
    </ul>
    <OvEmpty v-else icon="field" :title="t('templates.noFields')" />
    <FieldDialog v-model:open="open" :ctx="ctx" :field-id="editing" />
  </section>
</template>
