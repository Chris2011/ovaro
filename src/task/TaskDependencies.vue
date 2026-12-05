<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { OvButton, OvIcon, OvIconButton, OvInput, OvPopover } from '@/shared/ui';
import { dependents } from '@/workspace/queries';
import type { Task } from '@/workspace/types';
import { useWorkspaceStore } from '@/workspace/workspaceStore';

/** "Waiting on" (blocked by) and "Blocking" lists of a task, with a picker to add what it waits on. */
const { task } = defineProps<{ task: Task }>();
const { t } = useI18n();
const { run } = useServices();
const store = useWorkspaceStore();
const open = shallowRef(false);
const query = shallowRef('');

const waitingOn = computed(() => task.dependencyIds.map((id) => store.ws.tasks[id]).filter((x) => !!x));
const blocking = computed(() => dependents(store.ws, task.id));
const candidates = computed(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) {
    return [];
  }
  return Object.values(store.ws.tasks)
    .filter((x) => x.id !== task.id && !task.dependencyIds.includes(x.id) && x.name.toLowerCase().includes(q))
    .slice(0, 12);
});

async function add(id: string) {
  open.value = false;
  query.value = '';
  await run('task.addDependency', { id: task.id, blockedById: id });
}
</script>

<template>
  <div class="flex flex-col gap-1 text-sm">
    <div v-for="dep in waitingOn" :key="dep.id" class="group flex items-center gap-2">
      <OvIcon :name="dep.completed ? 'check-circle' : 'ban'" :class="dep.completed ? 'text-success' : 'text-warning'" :size="14" />
      <OvButton
        variant="bare"
        class="min-w-0 truncate rounded px-1 text-left hover:bg-base-200"
        :class="{ 'line-through opacity-60': dep.completed }"
        @click="run('task.open', { id: dep.id })"
      >
        {{ t('task.waitingOn') }}: {{ dep.name }}
      </OvButton>
      <OvIconButton
        size="xs"
        class="opacity-0 group-hover:opacity-100 focus:opacity-100"
        :label="t('task.removeDependency')"
        @click="run('task.removeDependency', { id: task.id, blockedById: dep.id })"
      >
        <OvIcon name="close" />
      </OvIconButton>
    </div>
    <div v-for="dep in blocking" :key="dep.id" class="flex items-center gap-2">
      <OvIcon name="dependency" :size="14" class="opacity-60" />
      <OvButton variant="bare" class="min-w-0 truncate rounded px-1 text-left hover:bg-base-200" @click="run('task.open', { id: dep.id })"
        >{{ t('task.blocking') }}: {{ dep.name }}</OvButton
      >
    </div>
    <OvPopover v-model:open="open" :width="300" :label="t('task.addDependency')">
      <template #trigger="{ toggle }">
        <OvButton
          variant="bare"
          class="flex items-center gap-1 rounded-md px-1 py-0.5 text-sm opacity-60 hover:bg-base-200 hover:opacity-100"
          @click.stop="toggle"
        >
          <OvIcon name="add" :size="14" />{{ t('task.addDependency') }}
        </OvButton>
      </template>
      <div class="p-1">
        <OvInput
          v-model="query"
          size="sm"
          :placeholder="t('task.taskSearch')"
          :aria-label="t('task.taskSearch')"
          @keydown.enter.prevent="candidates[0] && add(candidates[0].id)"
        />
      </div>
      <OvButton
        v-for="c in candidates"
        :key="c.id"
        variant="bare"
        class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-base-200"
        @click="add(c.id)"
      >
        <OvIcon :name="c.completed ? 'check-circle' : 'circle'" :size="14" /><span class="truncate">{{ c.name }}</span>
      </OvButton>
    </OvPopover>
  </div>
</template>
