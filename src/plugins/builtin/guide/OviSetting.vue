<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { OvSegmentedControl, OvToggle } from '@/shared/ui';
import type { Chattiness, Guide } from './guide';

/** Settings section: Ovi on or off, how much he says on his own, and whether he reads aloud. */
const { guide } = defineProps<{ guide: Guide }>();
const { t } = useI18n();
const options = computed(() =>
  (['quiet', 'normal', 'chatty'] as Chattiness[]).map((value) => ({ value, label: t(`guide.chattiness.${value}`) })),
);
</script>

<template>
  <section class="flex flex-col gap-2 border-t border-base-300 pt-4" data-testid="ovi-setting">
    <h2 class="font-semibold">{{ t('guide.name') }}</h2>
    <OvToggle v-model="guide.shown.value" :label="t('guide.setting.show')" />
    <OvSegmentedControl v-model="guide.chattiness.value" :options="options" :label="t('guide.setting.chattiness')" />
    <p class="text-sm opacity-70">{{ t('guide.setting.chattinessHint') }}</p>
    <OvToggle v-model="guide.speaks.value" :label="t('guide.setting.speaks')" :disabled="!guide.voice.available()" />
  </section>
</template>
