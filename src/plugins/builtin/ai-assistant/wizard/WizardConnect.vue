<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { OvButton, OvInput } from '@/shared/ui';
import SetupStep from './SetupStep.vue';
import { useAiSetup } from './useAiSetup';

/** Step 2: how to start the server, its address and key, and a connection test. */
const { t } = useI18n();
const { draft, info, models, error, testing, test } = useAiSetup();
const TEST_LABELS = { true: 'ai-assistant.wizard.testing', false: 'ai-assistant.wizard.test' } as const;
</script>

<template>
  <div class="space-y-3">
    <h3 class="font-semibold">{{ t(info.name) }}</h3>
    <ol class="list-decimal space-y-1 ps-5">
      <SetupStep v-for="key in info.setup" :key="key" :text="t(key)" />
    </ol>
    <div class="space-y-1">
      <label for="ai-base-url" class="text-sm font-medium">{{ t('ai-assistant.wizard.baseUrl') }}</label>
      <OvInput id="ai-base-url" v-model="draft.baseUrl" spellcheck="false" data-testid="ai-base-url" />
    </div>
    <div class="space-y-1">
      <label for="ai-key" class="text-sm font-medium">
        {{ t('ai-assistant.wizard.apiKey') }} <span v-if="!info.needsKey" class="opacity-70">{{ t('ai-assistant.wizard.optional') }}</span>
      </label>
      <OvInput
        id="ai-key"
        v-model="draft.apiKey"
        type="password"
        autocomplete="off"
        spellcheck="false"
        :placeholder="t('ai-assistant.wizard.leaveEmpty')"
      />
      <p class="text-xs opacity-70">{{ t('ai-assistant.wizard.keyHint') }}</p>
    </div>
    <!-- Room for one line of result, so the dialog does not grow when the test answers. -->
    <div class="flex min-h-10 flex-wrap items-center gap-3">
      <OvButton variant="primary" :disabled="testing" data-testid="ai-test" @click="test">{{ t(TEST_LABELS[`${testing}`]) }}</OvButton>
      <span v-if="models.length" class="font-medium text-success" data-testid="ai-connected">
        ✓ {{ t('ai-assistant.wizard.connected', { count: models.length }, models.length) }}
      </span>
      <span v-else-if="error" class="text-sm text-error" role="alert" data-testid="ai-error">{{
        t(`errors.${error.code}`, error.params)
      }}</span>
    </div>
  </div>
</template>
