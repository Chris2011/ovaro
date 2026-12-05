<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { useSettings, type ThemeChoice } from './settingsStore';
import { OvSegmentedControl, type SegmentOption } from '@/shared/ui';

const { t } = useI18n();
const settings = useSettings();
const { run } = useServices();

const options = computed<SegmentOption<ThemeChoice>[]>(() =>
  (['system', 'light', 'dark'] as const).map((value) => ({ value, label: t(`theme.${value}`) })),
);

const theme = computed({
  get: () => settings.theme,
  set: (value: ThemeChoice) => void run('app.setTheme', { theme: value }),
});
</script>

<template>
  <fieldset class="fieldset">
    <legend class="fieldset-legend text-base">{{ t('theme.label') }}</legend>
    <OvSegmentedControl v-model="theme" :options="options" :label="t('theme.label')" test-id-prefix="theme" />
  </fieldset>
</template>
