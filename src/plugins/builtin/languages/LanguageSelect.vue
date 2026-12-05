<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext } from '@/plugin-api';
import { OvSelect, type SelectOption } from '@/shared/ui';
import type { Language } from './index';

/** Language dropdown, used in the header and in the settings. Switching goes through `languages.set`. */
const { ctx, languages, size = 'md' } = defineProps<{ ctx: PluginContext; languages: Language[]; size?: 'sm' | 'md' }>();
const { t } = useI18n();

const options = computed<SelectOption<string>[]>(() => languages.map((l) => ({ value: l.code, label: l.label })));

const locale = computed({
  get: () => ctx.i18n.locale(),
  set: (value: string) => void ctx.commands.execute('languages.set', { locale: value }),
});
</script>

<template>
  <OvSelect v-model="locale" :options="options" :label="t('languages.label')" :size="size" />
</template>
