<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { OvButton, OvCheckbox, OvDialog } from '@/shared/ui';
import { useWorkspaceStore } from '@/workspace/workspaceStore';
import { deleteQuestion } from './deleteTasks';

/** Asks before tasks are deleted; "Don't ask again" turns the question off (Settings turn it on again). */
const { t } = useI18n();
const { run } = useServices();
const store = useWorkspaceStore();
const dontAsk = shallowRef(false);
watch(deleteQuestion, () => (dontAsk.value = false));

const ids = computed(() => deleteQuestion.value?.ids ?? []);
const task = computed(() => store.ws.tasks[ids.value[0] ?? '']);

function close(yes: boolean) {
  const question = deleteQuestion.value;
  deleteQuestion.value = undefined;
  question?.answer(yes);
}
async function confirm() {
  if (dontAsk.value) {
    await run('app.setConfirmDelete', { on: false });
  }
  close(true);
}
</script>

<template>
  <OvDialog
    :open="!!deleteQuestion"
    :label="t('task.deleteDialog')"
    :close-label="t('nav.close')"
    @update:open="(open: boolean) => !open && close(false)"
  >
    <div v-if="deleteQuestion" class="p-5" data-testid="delete-dialog">
      <h2 class="mb-2 font-display text-lg break-words">
        {{ ids.length === 1 ? t('task.deleteTitle', { name: task?.name || '…' }) : t('task.deleteTitleMany', { n: ids.length }) }}
      </h2>
      <p class="text-sm opacity-80">
        <template v-if="ids.length === 1 && task?.subtaskIds.length">{{
          t('task.deleteSubtasks', { n: task.subtaskIds.length }, task.subtaskIds.length)
        }}</template>
        {{ t('task.deleteText') }}
      </p>
      <OvCheckbox v-model="dontAsk" class="mt-4" :label="t('task.deleteDontAsk')" data-testid="delete-dont-ask" />
      <div class="mt-5 flex flex-wrap justify-end gap-2">
        <OvButton data-testid="delete-cancel" @click="close(false)">{{ t('task.deleteCancel') }}</OvButton>
        <OvButton variant="error" autofocus data-testid="delete-confirm" @click="confirm">{{ t('task.delete') }}</OvButton>
      </div>
    </div>
  </OvDialog>
</template>
