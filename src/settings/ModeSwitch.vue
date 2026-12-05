<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import type { UiMode } from './settingsStore';
import { useSettings } from './settingsStore';
import { OvSegmentedControl, type SegmentOption } from '@/shared/ui';

const { t } = useI18n();
const settings = useSettings();
const { run } = useServices();

const options = computed<SegmentOption<UiMode>[]>(() =>
  (['simple', 'pro'] as const).map((m) => ({ value: m, label: t(`mode.${m}`), title: t(`mode.${m}Hint`) })),
);

const mode = computed({
  get: () => settings.mode,
  set: (value: UiMode) => void run('app.setMode', { mode: value }),
});
</script>

<template>
  <OvSegmentedControl v-model="mode" :options="options" :label="t('mode.label')" test-id-prefix="mode" />
</template>
