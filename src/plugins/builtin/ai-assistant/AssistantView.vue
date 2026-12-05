<script setup lang="ts">
import { shallowRef, type ShallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { OvButton, OvCard, OvPageHeader } from '@/shared/ui';
import ChatPanel from './chat/ChatPanel.vue';
import type { Conversation } from './conversation';
import type { ChatHistory } from './history';
import type { AiConfig } from './providers';
import AiWizard from './wizard/AiWizard.vue';

/** The AI assistant's page: the chat once a model is set up, before that the way to the set-up wizard. */
const { config, history, conversation } = defineProps<{ config: ShallowRef<AiConfig>; history: ChatHistory; conversation: Conversation }>();
const { t } = useI18n();

const wizard = shallowRef(false);
</script>

<template>
  <section class="mx-auto max-w-3xl space-y-6" data-testid="ai-assistant">
    <OvPageHeader :title="t('ai-assistant.page.title')" :subtitle="t('ai-assistant.page.subtitle')" />
    <ChatPanel v-if="config.value.configured" :config="config" :history="history" :conversation="conversation" @settings="wizard = true" />
    <OvCard v-else data-testid="ai-status">
      <h2 class="font-display text-lg font-semibold">{{ t('ai-assistant.page.notSetUp') }}</h2>
      <p class="opacity-80">{{ t('ai-assistant.page.notSetUpText') }}</p>
      <div>
        <OvButton variant="primary" data-testid="ai-set-up" data-tour="ai-set-up" @click="wizard = true">{{
          t('ai-assistant.page.setUp')
        }}</OvButton>
      </div>
    </OvCard>
    <!-- Mounted only while open: each opening starts from the saved settings. -->
    <AiWizard v-if="wizard" v-model:open="wizard" :config="config" />
  </section>
</template>
