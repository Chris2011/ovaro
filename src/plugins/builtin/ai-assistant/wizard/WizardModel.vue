<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { OvButton, OvInput } from '@/shared/ui';
import PullProgress from '../PullProgress.vue';
import { MODEL_PRESETS, presetVariants } from '../presets';
import { cancelDownload, downloads, normModel, quantFromName } from '../providers';
import ModelPresetCard from './ModelPresetCard.vue';
import { useAiSetup } from './useAiSetup';

/** Step 3: a recommended model (installed with one click), another model on the server, or one typed in. */
const { t } = useI18n();
const { draft, models, quants } = useAiSetup();

/** Every name a preset is used under – not listed again as "other models". */
const presetNames = computed(() => new Set(MODEL_PRESETS.flatMap(presetVariants).map((v) => normModel(v.name))));
const otherModels = computed(() => models.value.filter((model) => !presetNames.value.has(normModel(model))));
/** Downloads started elsewhere – shown, so a running download is never invisible here. */
const otherDownloads = computed(() => Object.keys(downloads).filter((name) => !presetNames.value.has(normModel(name))));
const VARIANTS = { true: 'primary', false: 'outline' } as const;
/** The quantization Ollama reports, unless the name already says it. */
const quantOf = (model: string) => (quantFromName(model) ? '' : (quants.value[normModel(model)] ?? ''));
</script>

<template>
  <div class="space-y-3">
    <p>{{ t('ai-assistant.wizard.modelIntro') }}</p>
    <div class="space-y-2">
      <ModelPresetCard v-for="preset in MODEL_PRESETS" :key="preset.id" :preset="preset" />
    </div>
    <template v-if="otherDownloads.length">
      <h3 class="text-sm font-medium">{{ t('ai-assistant.wizard.runningDownloads') }}</h3>
      <div v-for="name in otherDownloads" :key="name" class="rounded-box border border-base-300 p-3">
        <div class="mb-2 flex items-center gap-2">
          <code class="min-w-0 grow truncate text-xs">{{ name }}</code>
          <OvButton v-if="!downloads[name]!.error" size="sm" @click="cancelDownload(name)">{{ t('ai-assistant.wizard.cancel') }}</OvButton>
        </div>
        <PullProgress :progress="downloads[name]!" />
      </div>
    </template>
    <template v-if="otherModels.length">
      <h3 class="text-sm font-medium">{{ t('ai-assistant.wizard.otherModels') }}</h3>
      <div class="flex max-h-52 flex-wrap gap-2 overflow-auto">
        <OvButton
          v-for="model in otherModels"
          :key="model"
          size="sm"
          class="font-mono"
          :variant="VARIANTS[`${draft.model === model}`]"
          :aria-pressed="draft.model === model"
          @click="draft.model = model"
        >
          {{ model }} <span v-if="quantOf(model)" class="text-xs opacity-70">{{ quantOf(model) }}</span>
        </OvButton>
      </div>
    </template>
    <div class="space-y-1">
      <label for="ai-model" class="text-sm font-medium">{{ t('ai-assistant.wizard.enterModel') }}</label>
      <OvInput
        id="ai-model"
        v-model="draft.model"
        spellcheck="false"
        :placeholder="t('ai-assistant.wizard.modelPlaceholder')"
        data-testid="ai-model"
      />
      <p class="text-xs opacity-70">{{ t('ai-assistant.wizard.installHint') }}</p>
    </div>
  </div>
</template>
