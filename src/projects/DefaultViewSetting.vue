<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { useSettings } from '@/settings/settingsStore';
import { byOrder } from '@/shared/contributions';
import { tr } from '@/shared/i18n/i18n';
import { OvSelect } from '@/shared/ui';
import { projectViews } from '@/shell/slots';

/** Which view a project opens in when you click it: List by default, any other view, or its first tab. */
const { t } = useI18n();
const settings = useSettings();
const { run } = useServices();
const options = computed(() => [
  { value: '', label: t('settings.defaultViewFirst') },
  ...byOrder(projectViews).map((v) => ({ value: v.kind, label: tr(v.label) })),
]);
const view = computed({
  get: () => settings.defaultView,
  set: (value: string) => void run('app.setDefaultView', { view: value }),
});
</script>

<template>
  <fieldset class="fieldset">
    <legend class="fieldset-legend text-base">{{ t('settings.defaultView') }}</legend>
    <OvSelect v-model="view" :options="options" :label="t('settings.defaultView')" class="max-w-60" data-testid="default-view" />
    <p class="text-xs opacity-70">{{ t('settings.defaultViewHint') }}</p>
  </fieldset>
</template>
