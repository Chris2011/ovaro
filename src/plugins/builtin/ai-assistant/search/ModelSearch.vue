<script setup lang="ts">
import { computed, onMounted, shallowRef, watch, type ShallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { OvAlert, OvButton, OvDialog, OvSkeletonRows } from '@/shared/ui';
import { listModels, startDownload, type AiConfig } from '../providers';
import type { HfQuant } from './hfSearch';
import ModelFiles from './ModelFiles.vue';
import ResultRow from './ResultRow.vue';
import SearchBar from './SearchBar.vue';
import { useHfDetail } from './useHfDetail';
import { useHfSearch } from './useHfSearch';

/** Model search on Hugging Face: find a GGUF model, download it with Ollama, and chat with it. */
const open = defineModel<boolean>('open', { required: true });
const { config } = defineProps<{ config: ShallowRef<AiConfig> }>();
const { t } = useI18n();

const { query, smallOnly, sort, results, shown, loading, error, run } = useHfSearch();
const files = useHfDetail();
// new results close the opened one
watch(results, files.close);

/** The models installed in Ollama, lower case – for "installed" marks and "Use". */
const installed = shallowRef(new Set<string>());
const isOllama = computed(() => config.value.provider === 'ollama');
async function refresh(): Promise<void> {
  if (isOllama.value) {
    installed.value = new Set((await listModels(config.value).catch(() => [])).map((name) => name.toLowerCase()));
  }
}
const hasRepo = (id: string) => [...installed.value].some((name) => name.startsWith(`hf.co/${id.toLowerCase()}:`));

async function download(quant: HfQuant): Promise<void> {
  if (await startDownload(config.value, quant.ollamaName)) {
    await refresh();
  }
}
function use(name: string): void {
  config.value = { ...config.value, model: name, configured: true };
  open.value = false;
}

onMounted(() => {
  void run();
  void refresh();
});
</script>

<template>
  <OvDialog v-model:open="open" :label="t('ai-assistant.search.title')" :close-label="t('ai-assistant.wizard.close')">
    <div class="flex h-[85vh] flex-col" data-testid="ai-search">
      <header class="space-y-3 border-b border-base-300 p-4">
        <div>
          <h2 class="font-display text-xl font-semibold">{{ t('ai-assistant.search.title') }}</h2>
          <p class="text-xs opacity-70">{{ t('ai-assistant.search.subtitle') }}</p>
        </div>
        <SearchBar v-model:query="query" v-model:sort="sort" v-model:small-only="smallOnly" />
        <OvAlert v-if="!isOllama">{{ t('ai-assistant.search.ollamaOnly') }}</OvAlert>
      </header>
      <div class="min-h-0 grow overflow-y-auto">
        <OvSkeletonRows v-if="loading" :rows="6" :label="t('ai-assistant.search.searching')" class="px-2" />
        <p v-else-if="error" class="p-4 text-error" role="alert">{{ t(`errors.${error.code}`, error.params) }}</p>
        <p v-else-if="!shown.length" class="p-4 opacity-70">
          {{ smallOnly && results.length ? t('ai-assistant.search.onlyBigger') : t('ai-assistant.search.nothing') }}
        </p>
        <div v-for="model in shown" v-else :key="model.id" class="border-b border-base-300">
          <ResultRow :model="model" :open="files.openId.value === model.id" :installed="hasRepo(model.id)" @toggle="files.toggle(model)" />
          <ModelFiles
            v-if="files.openId.value === model.id"
            :model="model"
            :detail="files.detail.value"
            :loading="files.loading.value"
            :error="files.error.value"
            :installed="installed"
            :can-download="isOllama"
            @use="use"
            @download="download"
          />
        </div>
      </div>
      <footer class="flex items-center gap-2 border-t border-base-300 p-3 text-xs opacity-80">
        <span class="grow">{{ t('ai-assistant.search.privacy') }}</span>
        <OvButton size="sm" @click="open = false">{{ t('ai-assistant.wizard.close') }}</OvButton>
      </footer>
    </div>
  </OvDialog>
</template>
