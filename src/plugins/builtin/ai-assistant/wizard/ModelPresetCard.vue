<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { OvButton, OvRadio, OvSelect } from '@/shared/ui';
import PullProgress from '../PullProgress.vue';
import { RECOMMENDED_QUANT, presetVariants, type ModelPreset } from '../presets';
import { cancelDownload, downloads } from '../providers';
import { useAiSetup } from './useAiSetup';

/** One recommended model: quantization, size, install or cancel with Ollama; chosen once it is installed. */
const { preset } = defineProps<{ preset: ModelPreset }>();
const { t, n } = useI18n();
const { draft, chosenQuants, variantInstalled, variantOf, choosePreset, install } = useAiSetup();

const variants = computed(() => presetVariants(preset));
const variant = computed(() => variantOf(preset));
const download = computed(() => downloads[variant.value.name]);
const isInstalled = computed(() => variantInstalled(variant.value));
const chosen = computed(() => draft.model === variant.value.name && isInstalled.value);
const quantOptions = computed(() =>
  variants.value.map((v) => ({
    value: v.quant,
    label: `${v.quant}${v.quant === RECOMMENDED_QUANT ? ' ★' : ''}${variantInstalled(v) ? ' ✓' : ''}`,
  })),
);
const quant = computed({
  get: () => variant.value.quant,
  set: (value: string) => {
    chosenQuants[preset.id] = value;
    choosePreset(preset);
  },
});
const LOOKS = { true: 'border-primary bg-accent text-accent-content', false: 'border-base-300' } as const;
</script>

<template>
  <div class="rounded-box border p-3" :class="LOOKS[`${chosen}`]" :data-testid="`ai-preset-${preset.id}`">
    <div class="flex flex-wrap items-center gap-2">
      <label class="flex min-w-0 grow cursor-pointer items-center gap-2">
        <OvRadio
          :model-value="chosen ? preset.id : ''"
          name="ai-preset"
          :value="preset.id"
          :disabled="!isInstalled"
          @update:model-value="choosePreset(preset)"
        />
        <span class="font-semibold">{{ preset.label }}</span>
      </label>
      <OvSelect v-model="quant" size="sm" class="w-auto font-mono" :options="quantOptions" :label="t('ai-assistant.wizard.quantTitle')" />
      <span class="text-xs tabular-nums opacity-70"
        >{{ variant.estimated ? '≈ ' : '' }}{{ n(variant.size, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) }} GB</span
      >
      <span v-if="isInstalled" class="min-w-24 text-right text-sm font-medium text-success">{{ t('ai-assistant.wizard.installed') }}</span>
      <template v-else-if="draft.provider === 'ollama'">
        <OvButton v-if="download && !download.error" size="sm" class="min-w-24" @click="cancelDownload(variant.name)">
          {{ t('ai-assistant.wizard.cancel') }}
        </OvButton>
        <OvButton v-else size="sm" class="min-w-24" :data-testid="`ai-install-${preset.id}`" @click="install(preset)">
          {{ download?.error ? t('ai-assistant.wizard.retry') : t('ai-assistant.wizard.install') }}
        </OvButton>
      </template>
    </div>
    <p class="mt-1 text-sm opacity-80">{{ t(preset.note) }}</p>
    <PullProgress v-if="download" class="mt-2" :progress="download" />
  </div>
</template>
