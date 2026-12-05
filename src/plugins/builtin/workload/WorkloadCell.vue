<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Id, PluginContext, Workspace } from '@/plugin-api';
import { OvButton, OvPopover } from '@/shared/ui';

/**
 * One person × day (or week): the effort as a bar against the capacity line, red when over capacity, striped on
 * vacation. A click lists the tasks behind it; task chips can be dropped here.
 */
const { ctx, value, capacity, vacation, taskIds, label } = defineProps<{
  ctx: PluginContext;
  value: number;
  capacity: number;
  vacation: boolean;
  taskIds: Id[];
  label: string;
  unit: string;
}>();
const emit = defineEmits<{ drop: [taskId: Id] }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const open = shallowRef(false);
const over = computed(() => value > capacity + 0.001);
const scale = computed(() => Math.max(value, capacity * 1.25, 0.001));
const fmt = (v: number) => String(Math.round(v * 10) / 10);
const dragOver = shallowRef(false);

function onDrop(e: DragEvent) {
  dragOver.value = false;
  const id = e.dataTransfer?.getData('text/plain');
  if (id) {
    emit('drop', id);
  }
}
async function show(id: Id) {
  open.value = false;
  await ctx.ui.openTask(id);
}
</script>

<template>
  <OvPopover v-model:open="open" :width="300" :label="label">
    <template #trigger="{ toggle }">
      <OvButton
        variant="bare"
        class="relative flex h-12 flex-1 items-center justify-center overflow-hidden border-r border-base-300 text-xs"
        :class="[
          vacation ? 'bg-[repeating-linear-gradient(135deg,var(--color-base-300)_0_4px,transparent_4px_9px)]' : '',
          dragOver ? 'outline-2 -outline-offset-2 outline-primary' : '',
        ]"
        :aria-label="`${label}: ${fmt(value)} ${unit} / ${fmt(capacity)}`"
        @click="toggle"
        @dragover.prevent="dragOver = true"
        @dragleave="dragOver = false"
        @drop.prevent="onDrop"
      >
        <span
          v-if="value"
          class="absolute inset-x-1 bottom-0 rounded-t-sm"
          :class="over ? 'bg-error/70' : 'bg-primary/40'"
          :style="{ height: `${(value / scale) * 100}%` }"
        />
        <span
          v-if="capacity"
          class="absolute inset-x-0 border-t border-dashed border-base-content/50"
          :style="{ bottom: `${(capacity / scale) * 100}%` }"
        />
        <span v-if="value" class="relative font-medium tabular-nums" :class="over ? 'text-error' : ''">{{ fmt(value) }}</span>
      </OvButton>
    </template>
    <p class="px-3 pt-2 pb-1 text-xs opacity-70">
      {{ label }} · {{ fmt(value) }} {{ unit }} / {{ fmt(capacity) }}
      <strong v-if="over" class="text-error">· {{ t('workload.over') }}</strong>
    </p>
    <ul class="flex flex-col">
      <li v-for="id in taskIds" :key="id">
        <OvButton variant="bare" class="block w-full truncate rounded-md px-3 py-1.5 text-left hover:bg-base-200" @click="show(id)">{{
          ws.tasks[id]?.name
        }}</OvButton>
      </li>
      <li v-if="!taskIds.length" class="px-3 py-1.5 opacity-60">{{ t('workload.noTasks') }}</li>
    </ul>
  </OvPopover>
</template>
