<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { queries, type PluginContext, type Project, type Workspace } from '@/plugin-api';
import { OvButton, OvEmpty, OvSegmentedControl } from '@/shared/ui';
import AttachmentThumb from './AttachmentThumb.vue';
import { kindOf, type FileKind } from './files';

/** The Files tab: every attachment of the project's tasks as a grid, filtered by kind; a click opens the task. */
const { ctx, project } = defineProps<{ ctx: PluginContext; project: Project }>();
const { t } = useI18n();
const filter = shallowRef<'all' | FileKind>('all');
const ws = computed(() => ctx.workspace.get() as Workspace);
const files = computed(() => {
  const taskIds = new Set(queries.projectTasksDeep(ws.value, project.id).map((x) => x.id));
  return Object.values(ws.value.attachments)
    .filter((a) => a.target.type === 'task' && taskIds.has(a.target.id) && (filter.value === 'all' || kindOf(a) === filter.value))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
});
const filters = computed(() =>
  (['all', 'image', 'video', 'document', 'link'] as const).map((value) => ({ value, label: t(`view-files.kinds.${value}`) })),
);
</script>

<template>
  <div class="px-6 py-6">
    <OvSegmentedControl v-model="filter" :options="filters" :label="t('view-files.filter')" test-id-prefix="files-filter" />
    <OvEmpty v-if="!files.length" icon="files" :title="t('view-files.empty')" :text="t('view-files.emptyText')" />
    <ul class="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
      <li v-for="a in files" :key="a.id">
        <OvButton
          variant="bare"
          class="flex w-full flex-col overflow-hidden rounded-box border border-base-300 text-left hover:border-primary"
          :aria-label="t('view-files.openTask', { name: a.name })"
          @click="ctx.ui.openTask(a.target.id)"
        >
          <span class="aspect-[4/3] w-full overflow-hidden"><AttachmentThumb :attachment="a" /></span>
          <span class="block w-full truncate px-2 pt-2 text-sm font-medium">{{ a.name }}</span>
          <span class="block w-full truncate px-2 pb-2 text-xs opacity-60">{{ ws.tasks[a.target.id]?.name }}</span>
        </OvButton>
      </li>
    </ul>
  </div>
</template>
