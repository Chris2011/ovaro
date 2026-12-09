<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { useSettings } from '@/settings/settingsStore';
import { OvToggle } from '@/shared/ui';

/** Whether Ovaro asks before it deletes a task; on by default. */
const { t } = useI18n();
const settings = useSettings();
const { run } = useServices();
const on = computed({
  get: () => settings.confirmDelete,
  set: (value: boolean) => void run('app.setConfirmDelete', { on: value }),
});
</script>

<template>
  <fieldset class="fieldset">
    <OvToggle v-model="on" :label="t('settings.confirmDelete')" data-testid="confirm-delete" />
    <p class="text-xs opacity-70">{{ t('settings.confirmDeleteHint') }}</p>
  </fieldset>
</template>
