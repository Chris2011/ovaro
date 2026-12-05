<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { PluginContext } from '@/plugin-api';
import type { Language } from './index';
import LanguageSelect from './LanguageSelect.vue';

const { ctx, languages } = defineProps<{ ctx: PluginContext; languages: Language[] }>();
const { t } = useI18n();
</script>

<template>
  <fieldset class="fieldset">
    <legend class="fieldset-legend text-base">{{ t('languages.label') }}</legend>
    <LanguageSelect :ctx="ctx" :languages="languages" data-testid="locale-settings" />
  </fieldset>
</template>
