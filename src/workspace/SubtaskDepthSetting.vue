<script setup lang="ts">
import { shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { OvInput } from '@/shared/ui';
import { MAX_SUBTASK_DEPTH, subtaskDepth } from './subtaskDepth';
import { useWorkspaceStore } from './workspaceStore';

/** How deep subtasks may go in this workspace; applied when the field is left or Enter is pressed. */
const { t } = useI18n();
const { run } = useServices();
const store = useWorkspaceStore();
const depth = shallowRef(subtaskDepth(store.ws));
const moved = shallowRef<number>();
watch(
  () => subtaskDepth(store.ws),
  (d) => (depth.value = d),
);

async function apply() {
  moved.value = undefined;
  const r = await run<{ moved: number }>('workspace.setSubtaskDepth', { depth: Number(depth.value) });
  if (r.ok) {
    moved.value = r.value.moved;
  } else {
    depth.value = subtaskDepth(store.ws);
  }
}
</script>

<template>
  <fieldset class="fieldset">
    <legend class="fieldset-legend text-base">{{ t('settings.subtaskDepth') }}</legend>
    <OvInput
      v-model="depth"
      type="number"
      min="1"
      :max="MAX_SUBTASK_DEPTH"
      class="max-w-28"
      :aria-label="t('settings.subtaskDepth')"
      data-testid="subtask-depth"
      @change="apply"
    />
    <p class="text-xs opacity-70">{{ t('settings.subtaskDepthHint') }}</p>
    <p v-if="moved" role="status" class="text-xs">{{ t('settings.subtaskDepthMoved', { n: moved }) }}</p>
  </fieldset>
</template>
