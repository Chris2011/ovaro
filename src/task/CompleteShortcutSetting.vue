<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { useSettings } from '@/settings/settingsStore';
import { OvToggle } from '@/shared/ui';

/** Whether Ctrl+Enter (⌘+Enter) completes the open task; off by default. */
const { t } = useI18n();
const settings = useSettings();
const { run } = useServices();
const on = computed({
  get: () => settings.completeShortcut,
  set: (value: boolean) => void run('app.setCompleteShortcut', { on: value }),
});
</script>

<template>
  <fieldset class="fieldset">
    <OvToggle v-model="on" :label="t('settings.completeShortcut')" data-testid="complete-shortcut" />
    <p class="text-xs opacity-70">{{ t('settings.completeShortcutHint') }}</p>
  </fieldset>
</template>
