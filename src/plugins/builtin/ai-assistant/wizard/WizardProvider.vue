<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { OvChoiceCard } from '@/shared/ui';
import { PROVIDERS, type ProviderId } from '../providers';
import { useAiSetup } from './useAiSetup';

/** Step 1: which local AI server runs here (Ollama, LM Studio …). */
const { t } = useI18n();
const { draft, chooseProvider } = useAiSetup();
</script>

<template>
  <div class="space-y-3">
    <p>{{ t('ai-assistant.wizard.providerIntro') }}</p>
    <div class="grid gap-2 sm:grid-cols-2">
      <OvChoiceCard
        v-for="provider in PROVIDERS"
        :key="provider.id"
        :model-value="draft.provider"
        name="ai-provider"
        :value="provider.id"
        :title="t(provider.name)"
        :hint="t(provider.blurb)"
        :data-testid="`ai-provider-${provider.id}`"
        @update:model-value="chooseProvider($event as ProviderId)"
      />
    </div>
  </div>
</template>
