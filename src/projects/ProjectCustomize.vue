<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { byOrder } from '@/shared/contributions';
import { tr } from '@/shared/i18n/i18n';
import { OvDialog, OvIcon, OvIconButton, OvToggle } from '@/shared/ui';
import { customizeSections, projectViews } from '@/shell/slots';
import type { Project } from '@/workspace/types';
import { useWorkspaceStore } from '@/workspace/workspaceStore';
import AddFieldPopover from './AddFieldPopover.vue';

/**
 * "Customize" of a project in one place: its fields (add, order, remove), which views show as tabs, and what plugins
 * add (rules, bundles …).
 */
const open = defineModel<boolean>('open', { required: true });
const { project } = defineProps<{ project: Project }>();
const { t } = useI18n();
const { run } = useServices();
const store = useWorkspaceStore();

const fields = computed(() => project.customFieldIds.map((id) => store.ws.customFields[id]).filter((f) => !!f));
const views = computed(() => byOrder(projectViews).filter((v) => v.when?.(project) ?? true));
const extra = computed(() => byOrder(customizeSections));
function setTab(kind: string, on: boolean) {
  const order = byOrder(projectViews).map((v) => v.kind);
  const next = on ? [...project.views, kind].sort((a, b) => order.indexOf(a) - order.indexOf(b)) : project.views.filter((v) => v !== kind);
  void run('project.setViews', { id: project.id, views: next });
}
</script>

<template>
  <OvDialog v-model:open="open" :label="t('project.customizeTitle', { name: project.name })" :close-label="t('project.close')">
    <div class="flex items-center gap-2 border-b border-base-300 px-5 py-3">
      <h2 class="flex-1 font-semibold">{{ t('project.customizeTitle', { name: project.name }) }}</h2>
      <OvIconButton size="sm" :label="t('project.close')" @click="open = false"><OvIcon name="close" /></OvIconButton>
    </div>
    <div class="flex max-h-[70vh] flex-col gap-6 overflow-y-auto px-5 py-4" data-testid="project-customize">
      <section>
        <h3 class="font-medium">{{ t('project.fields') }}</h3>
        <p class="mb-2 text-xs opacity-60">{{ t('project.fieldsHint') }}</p>
        <ul class="mb-2 flex flex-col">
          <li v-for="(f, i) in fields" :key="f.id" class="group flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-base-200">
            <span class="min-w-0 flex-1 truncate">{{ f!.name }}</span>
            <span class="text-xs opacity-50">{{ t(`fields.types.${f!.type}`) }}</span>
            <OvIconButton
              v-if="i > 0"
              size="xs"
              class="opacity-0 group-hover:opacity-100 focus:opacity-100"
              :label="t('project.moveFieldUp', { name: f!.name })"
              @click="run('project.addField', { id: project.id, fieldId: f!.id, index: i - 1 })"
              ><OvIcon name="down" class="rotate-180"
            /></OvIconButton>
            <OvIconButton
              size="xs"
              class="opacity-0 group-hover:opacity-100 focus:opacity-100"
              :label="t('project.removeField', { name: f!.name })"
              @click="run('project.addField', { id: project.id, fieldId: f!.id, remove: true })"
              ><OvIcon name="close"
            /></OvIconButton>
          </li>
          <li v-if="!fields.length" class="px-2 py-1.5 text-sm opacity-60">{{ t('project.noFields') }}</li>
        </ul>
        <AddFieldPopover :project="project" />
      </section>
      <section>
        <h3 class="font-medium">{{ t('project.tabs') }}</h3>
        <p class="mb-2 text-xs opacity-60">{{ t('project.tabsHint') }}</p>
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <OvToggle
            v-for="v in views"
            :key="v.kind"
            :model-value="project.views.includes(v.kind)"
            :label="tr(v.label)"
            :disabled="project.views.length === 1 && project.views.includes(v.kind)"
            @update:model-value="(on: boolean) => setTab(v.kind, on)"
          />
        </div>
      </section>
      <component :is="s.component" v-for="s in extra" :key="s.id" v-bind="s.props" :project="project" @close="open = false" />
    </div>
  </OvDialog>
</template>
