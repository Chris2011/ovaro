<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import ModeSetting from './ModeSetting.vue';
import ThemeSetting from './ThemeSetting.vue';
import DefaultViewSetting from '@/projects/DefaultViewSetting.vue';
import CompleteShortcutSetting from '@/task/CompleteShortcutSetting.vue';
import ConfirmDeleteSetting from '@/task/ConfirmDeleteSetting.vue';
import SubtaskDepthSetting from '@/workspace/SubtaskDepthSetting.vue';
import { byOrder } from '@/shared/contributions';
import { settingsSections } from './settingsSections';
import { OvCard, OvPageHeader } from '@/shared/ui';

const { t } = useI18n();

/** Sections that plugins add (e.g. the language picker), in order. */
const sections = computed(() => byOrder(settingsSections));
</script>

<template>
  <section class="mx-auto max-w-3xl px-6 py-6">
    <OvPageHeader :title="t('settings.title')" :subtitle="t('settings.subtitle')" />
    <OvCard>
      <ModeSetting />
      <ThemeSetting />
      <DefaultViewSetting />
      <CompleteShortcutSetting />
      <ConfirmDeleteSetting />
      <SubtaskDepthSetting />
      <component :is="section.component" v-for="section in sections" :key="section.id" v-bind="section.props" />
    </OvCard>
  </section>
</template>
