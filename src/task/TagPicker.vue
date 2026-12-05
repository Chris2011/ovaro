<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { OvButton, OvChip, OvIcon, OvInput, OvPopover } from '@/shared/ui';
import type { Task } from '@/workspace/types';
import { useWorkspaceStore } from '@/workspace/workspaceStore';

/** The tags of a task as chips, plus a picker that finds or creates a tag by name. */
const { task } = defineProps<{ task: Task }>();
const { t } = useI18n();
const { run } = useServices();
const store = useWorkspaceStore();
const open = shallowRef(false);
const query = shallowRef('');

const tags = computed(() => task.tagIds.map((id) => store.ws.tags[id]).filter((x) => !!x));
const matches = computed(() => {
  const q = query.value.trim().toLowerCase();
  return Object.values(store.ws.tags).filter((tag) => !task.tagIds.includes(tag.id) && (!q || tag.name.toLowerCase().includes(q)));
});
const exact = computed(() => Object.values(store.ws.tags).some((tag) => tag.name.toLowerCase() === query.value.trim().toLowerCase()));

async function add(tagId?: string) {
  await run('task.addTag', tagId ? { id: task.id, tagId } : { id: task.id, name: query.value });
  query.value = '';
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-1">
    <OvChip
      v-for="tag in tags"
      :key="tag.id"
      :color="tag.color"
      :remove-label="t('task.removeTag', { tag: tag.name })"
      @remove="run('task.removeTag', { id: task.id, tagId: tag.id })"
    >
      {{ tag.name }}
    </OvChip>
    <OvPopover v-model:open="open" :width="240" :label="t('task.tags')">
      <template #trigger="{ toggle }">
        <OvButton
          variant="bare"
          class="flex items-center gap-1 rounded-md px-1 py-0.5 text-sm opacity-60 hover:bg-base-200 hover:opacity-100"
          data-field="tags"
          @click.stop="toggle"
        >
          <OvIcon name="add" :size="14" />{{ tags.length ? '' : t('task.addTag') }}
        </OvButton>
      </template>
      <div class="p-1">
        <OvInput
          v-model="query"
          size="sm"
          :placeholder="t('task.tagSearch')"
          :aria-label="t('task.tagSearch')"
          @keydown.enter.prevent="matches[0] && exact ? add(matches[0].id) : query.trim() && add()"
        />
      </div>
      <OvButton
        v-for="tag in matches"
        :key="tag.id"
        variant="bare"
        class="flex w-full items-center rounded-md px-2 py-1.5 hover:bg-base-200"
        @click="add(tag.id)"
      >
        <OvChip :color="tag.color">{{ tag.name }}</OvChip>
      </OvButton>
      <OvButton
        v-if="query.trim() && !exact"
        variant="bare"
        class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 hover:bg-base-200"
        @click="add()"
      >
        <OvIcon name="add" />{{ t('task.createTag', { name: query.trim() }) }}
      </OvButton>
    </OvPopover>
  </div>
</template>
