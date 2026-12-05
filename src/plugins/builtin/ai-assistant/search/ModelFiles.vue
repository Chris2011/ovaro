<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { AppError } from '@/plugin-api';
import { OvButton } from '@/shared/ui';
import { formatBytes, formatCount } from '../format';
import { RECOMMENDED_QUANT } from '../presets';
import { cancelDownload, downloads } from '../providers';
import PullProgress from '../PullProgress.vue';
import { activeShare, speedClass, type HfDetail, type HfModel, type HfQuant } from './hfSearch';

/** The files of an opened result: one row per quantization with size, speed, and download, cancel or use. */
const { model, detail, loading, error, installed, canDownload } = defineProps<{
  model: HfModel;
  detail?: HfDetail;
  loading: boolean;
  error?: AppError;
  /** Installed models, lower case. */
  installed: ReadonlySet<string>;
  /** Downloads need Ollama. */
  canDownload: boolean;
}>();
const emit = defineEmits<{ use: [name: string]; download: [quant: HfQuant] }>();
const { t, n } = useI18n();

const SPEEDS = { fast: 'font-semibold text-success', mid: 'opacity-80', slow: 'text-error' } as const;
const ROWS = { true: 'bg-success/10', false: '' } as const;
const speed = (quant: HfQuant) => speedClass(quant.size, activeShare(model));
const quants = computed(() => detail?.quants ?? []);
</script>

<template>
  <div class="space-y-2 ps-3 pe-3 pb-3 text-sm sm:ps-8" data-testid="ai-search-files">
    <p v-if="loading" class="opacity-70" role="status">{{ t('ai-assistant.search.loadingFiles') }}</p>
    <p v-else-if="error" class="text-error" role="alert">{{ t(`errors.${error.code}`, error.params) }}</p>
    <template v-else-if="detail">
      <p class="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <span v-if="detail.params">{{
          t('ai-assistant.search.parameters', { count: n(detail.params / 1e9, { maximumFractionDigits: 1 }) })
        }}</span>
        <span v-if="detail.arch">{{ t('ai-assistant.search.architecture', { arch: detail.arch }) }}</span>
        <span v-if="detail.context">{{ t('ai-assistant.search.context', { tokens: formatCount(n, detail.context) }) }}</span>
        <OvButton variant="bare" class="underline" :href="`https://huggingface.co/${model.id}`" target="_blank" rel="noopener noreferrer">
          {{ t('ai-assistant.search.viewOnHf') }}
        </OvButton>
      </p>
      <p v-if="!model.chat" class="text-xs text-error">{{ t('ai-assistant.search.notChatTitle') }}</p>
      <p v-if="!quants.length" class="opacity-70">
        {{ detail?.split ? t('ai-assistant.search.onlySplit') : t('ai-assistant.search.noFiles') }}
      </p>
      <p v-else class="text-xs opacity-80">{{ t('ai-assistant.search.quantHint', { quant: RECOMMENDED_QUANT }) }}</p>
      <div
        v-for="quant in quants"
        :key="quant.quant"
        class="grid grid-cols-[minmax(5rem,auto)_5rem_1fr] items-center sm:grid-cols-[minmax(6rem,auto)_5rem_1fr_auto] gap-x-3 gap-y-1 rounded border-t border-base-300 px-2 py-1"
        :class="ROWS[`${quant.quant === RECOMMENDED_QUANT}`]"
        data-testid="ai-search-quant"
      >
        <span class="font-mono font-semibold">
          {{ quant.quant }}<span v-if="quant.quant === RECOMMENDED_QUANT" class="font-sans text-xs text-success"> ★</span>
        </span>
        <span class="text-end tabular-nums">{{ quant.size ? formatBytes(n, quant.size) : '?' }}</span>
        <span class="text-xs" :class="SPEEDS[speed(quant)]">{{ t(`ai-assistant.search.speed.${speed(quant)}`) }}</span>
        <!-- On a phone the button gets its own line, so nothing is cut off. -->
        <span class="col-span-full flex sm:col-span-1 sm:min-w-28 sm:justify-end">
          <OvButton
            v-if="downloads[quant.ollamaName] && !downloads[quant.ollamaName]!.error"
            size="sm"
            @click="cancelDownload(quant.ollamaName)"
          >
            {{ t('ai-assistant.wizard.cancel') }}
          </OvButton>
          <OvButton
            v-else-if="installed.has(quant.ollamaName.toLowerCase())"
            size="sm"
            variant="primary"
            :disabled="!model.chat"
            data-testid="ai-search-use"
            @click="emit('use', quant.ollamaName)"
          >
            {{ t('ai-assistant.search.use') }}
          </OvButton>
          <OvButton
            v-else
            size="sm"
            :disabled="!canDownload || model.gated || !model.chat"
            :title="
              model.gated
                ? t('ai-assistant.search.gatedTitle')
                : t('ai-assistant.search.downloadTitle', { size: formatBytes(n, quant.size) })
            "
            data-testid="ai-search-download"
            @click="emit('download', quant)"
          >
            {{ t('ai-assistant.search.download') }}
          </OvButton>
        </span>
        <PullProgress v-if="downloads[quant.ollamaName]" class="col-span-full" :progress="downloads[quant.ollamaName]!" />
      </div>
    </template>
  </div>
</template>
