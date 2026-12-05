<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { OvColorDot, OvButton, OvInput, OvPopover } from '@/shared/ui';
import { useWorkspaceStore } from '@/workspace/workspaceStore';

/**
 * Picks a project from a searchable list (open projects, without `exclude`). The trigger goes into the `trigger` slot
 * and gets `{ toggle }`; Enter takes the first match.
 */
const { label, exclude = [] } = defineProps<{ label: string; exclude?: string[] }>();
const emit = defineEmits<{ pick: [projectId: string] }>();
const { t } = useI18n();
const store = useWorkspaceStore();
const open = shallowRef(false);
const query = shallowRef('');

const candidates = computed(() => {
  const q = query.value.trim().toLowerCase();
  return Object.values(store.ws.projects).filter(
    (p) => p.kind === 'project' && !p.archived && !exclude.includes(p.id) && (!q || p.name.toLowerCase().includes(q)),
  );
});

function pick(projectId: string) {
  open.value = false;
  query.value = '';
  emit('pick', projectId);
}
</script>

<template>
  <OvPopover v-model:open="open" :width="260" :label="label">
    <template #trigger="{ toggle }"><slot name="trigger" :toggle="toggle" /></template>
    <div class="p-1">
      <OvInput
        v-model="query"
        size="sm"
        :placeholder="t('task.projectSearch')"
        :aria-label="t('task.projectSearch')"
        @keydown.enter.prevent="candidates[0] && pick(candidates[0].id)"
      />
    </div>
    <OvButton
      v-for="p in candidates"
      :key="p.id"
      variant="bare"
      class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-base-200"
      data-testid="project-pick"
      @click="pick(p.id)"
    >
      <OvColorDot :color="p.color" /><span class="truncate">{{ p.name }}</span>
    </OvButton>
  </OvPopover>
</template>
