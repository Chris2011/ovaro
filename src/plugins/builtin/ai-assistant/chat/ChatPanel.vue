<script setup lang="ts">
import { useIntervalFn } from '@vueuse/core';
import { computed, shallowRef, type ShallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { OvButton, OvCard } from '@/shared/ui';
import type { Conversation } from '../conversation';
import type { ChatHistory } from '../history';
import { providerInfo, type AiConfig } from '../providers';
import ChatComposer from './ChatComposer.vue';
import ChatHistoryList from './ChatHistoryList.vue';
import ChatMessages from './ChatMessages.vue';
import ModelSearch from '../search/ModelSearch.vue';

/**
 * The chat: the model in use and a search for others, earlier chats or the current one, a new chat, the settings, and
 * the message field.
 */
const { config, history, conversation } = defineProps<{ config: ShallowRef<AiConfig>; history: ChatHistory; conversation: Conversation }>();
const emit = defineEmits<{ settings: [] }>();
const { t } = useI18n();

const view = shallowRef<'chat' | 'history'>('chat');
const searching = shallowRef(false);
const turns = computed(() => history.state.sessions.find((s) => s.id === history.state.currentId)?.turns ?? []);
const chats = computed(() => history.state.sessions.filter((s) => s.turns.length).length);
const provider = computed(() => t(providerInfo(config.value.provider).name));
/** The clock of the answer being written. */
const now = shallowRef(Date.now());
useIntervalFn(() => conversation.busy.value && (now.value = Date.now()), 250);
const HISTORY_LOOKS = { true: 'primary', false: 'ghost' } as const;

function send(text: string): void {
  view.value = 'chat';
  now.value = Date.now();
  void conversation.send(text);
}
function newChat(): void {
  conversation.newChat();
  view.value = 'chat';
}
</script>

<template>
  <OvCard>
    <!-- Fixed height: the messages scroll inside, the page does not grow with the chat. -->
    <div class="-m-5 flex h-[70vh] min-h-96 flex-col" data-testid="ai-chat">
      <header class="flex flex-wrap items-center gap-2 border-b border-base-300 p-3 text-sm">
        <span class="min-w-0 grow truncate" :title="`${provider} · ${config.value.model}`">
          {{ provider }} · <b class="font-mono">{{ config.value.model }}</b>
        </span>
        <OvButton size="sm" variant="ghost" data-testid="ai-search-open" @click="searching = true">
          {{ t('ai-assistant.search.open') }}
        </OvButton>
        <OvButton
          size="sm"
          :variant="HISTORY_LOOKS[`${view === 'history'}`]"
          :aria-pressed="view === 'history'"
          data-testid="ai-history-toggle"
          @click="view = view === 'history' ? 'chat' : 'history'"
        >
          {{ t('ai-assistant.chat.history', { count: chats }) }}
        </OvButton>
        <OvButton size="sm" variant="ghost" :disabled="conversation.busy.value" data-testid="ai-new-chat" @click="newChat">
          {{ t('ai-assistant.chat.newChat') }}
        </OvButton>
        <OvButton size="sm" variant="ghost" data-testid="ai-settings" @click="emit('settings')">{{
          t('ai-assistant.page.settings')
        }}</OvButton>
      </header>
      <ChatHistoryList v-if="view === 'history'" :history="history" @open="view = 'chat'" />
      <ChatMessages v-else :turns="turns" :now="now" :conversation="conversation" @ask="send" />
      <ChatComposer :busy="conversation.busy.value" @send="send" @stop="conversation.stop()" />
    </div>
    <!-- Mounted only while open: each opening searches afresh. -->
    <ModelSearch v-if="searching" v-model:open="searching" :config="config" />
  </OvCard>
</template>
