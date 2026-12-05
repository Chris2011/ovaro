<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import type { UiMode } from './settingsStore';
import { useSettings } from './settingsStore';
import { OvChoiceCard } from '@/shared/ui';

const MODES: UiMode[] = ['simple', 'pro'];

const { t } = useI18n();
const settings = useSettings();
const { run } = useServices();

const mode = computed({
  get: () => settings.mode,
  set: (value: UiMode) => void run('app.setMode', { mode: value }),
});
</script>

<template>
  <fieldset class="fieldset">
    <legend class="fieldset-legend text-base">{{ t('mode.label') }}</legend>
    <div class="grid gap-3 sm:grid-cols-2">
      <OvChoiceCard v-for="m in MODES" :key="m" v-model="mode" name="mode" :value="m" :title="t(`mode.${m}`)" :hint="t(`mode.${m}Hint`)" />
    </div>
  </fieldset>
</template>
