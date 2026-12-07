<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { OvButton, OvIcon } from '@/shared/ui';
import { mentionsOf, taskNumber } from '@/workspace/taskRefs';
import type { Task } from '@/workspace/types';
import { useWorkspaceStore } from '@/workspace/workspaceStore';

/** "Mentioned in": the tasks whose description or comments link to this one (`#123`). */
const { task } = defineProps<{ task: Task }>();
const { t } = useI18n();
const { run } = useServices();
const store = useWorkspaceStore();
const mentions = computed(() => mentionsOf(store.ws, task.id));
</script>

<template>
  <section v-if="mentions.length" data-testid="task-mentions">
    <h3 class="mb-1 text-sm font-semibold">{{ t('task.mentionedIn') }}</h3>
    <ul class="flex flex-col gap-0.5">
      <li v-for="m in mentions" :key="m.id">
        <OvButton
          variant="bare"
          class="flex items-center gap-2 rounded-md px-1 py-0.5 text-sm hover:bg-base-200"
          @click="run('task.open', { id: m.id })"
        >
          <OvIcon :name="m.completed ? 'check-circle' : 'circle'" class="opacity-60" />
          <span class="font-mono text-xs opacity-60">{{ taskNumber(m) }}</span>
          <span class="truncate" :class="{ 'line-through opacity-60': m.completed }">{{ m.name }}</span>
        </OvButton>
      </li>
    </ul>
  </section>
</template>
