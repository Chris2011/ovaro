<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useAiSetup } from './useAiSetup';

/** Step 4: what is set up now. */
const { t } = useI18n();
const { draft, info } = useAiSetup();
</script>

<template>
  <div class="space-y-3 text-center" data-testid="ai-wizard-done">
    <div class="text-5xl text-success" aria-hidden="true">✓</div>
    <p>{{ t('ai-assistant.wizard.done', { provider: t(info.name), model: draft.model }) }}</p>
    <p class="text-sm opacity-70">{{ t('ai-assistant.wizard.tryHint') }}</p>
  </div>
</template>
