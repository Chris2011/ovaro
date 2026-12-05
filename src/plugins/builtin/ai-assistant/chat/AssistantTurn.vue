<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Conversation } from '../conversation';
import type { ChatTurn } from '../history';
import ActionList from './ActionList.vue';
import AnswerSources from './AnswerSources.vue';
import { clock, elapsed } from './time';

/** An answer: time, model and duration, the thoughts folded, the text, the commands it asked for, and how it ended. */
const { turn, now, conversation } = defineProps<{ turn: ChatTurn; now: number; conversation: Conversation }>();
const { t, locale } = useI18n();

const working = computed(() => turn.status === 'streaming');
const WORKING = { true: 'ai-assistant.chat.writing', false: 'ai-assistant.chat.thinking' } as const;
</script>

<template>
  <article class="max-w-[92%] self-start rounded-box border border-base-300 bg-base-100 px-3 py-2" data-testid="ai-answer">
    <header class="mb-1 flex flex-wrap items-center gap-2 text-xs opacity-70">
      <span>{{ clock(turn.createdAt, locale) }}</span>
      <span v-if="turn.model" class="rounded bg-base-200 px-1 font-mono">{{ turn.model }}</span>
      <span class="tabular-nums">⏱ {{ elapsed((turn.endedAt ?? now) - turn.createdAt) }}</span>
    </header>
    <details v-if="turn.thinking" class="mb-1 text-sm">
      <summary class="cursor-pointer opacity-70">{{ t('ai-assistant.chat.thoughts') }}</summary>
      <p class="mt-1 max-h-60 overflow-auto border-s-2 border-base-300 ps-2 text-xs whitespace-pre-wrap opacity-70">{{ turn.thinking }}</p>
    </details>
    <p v-if="turn.text" class="break-words whitespace-pre-wrap" data-testid="ai-answer-text">{{ turn.text }}</p>
    <ActionList v-if="turn.actions?.length" :turn="turn" :conversation="conversation" />
    <AnswerSources v-if="turn.sources?.length && turn.status !== 'streaming'" :sources="turn.sources" />
    <p v-if="working" class="mt-1 text-sm opacity-70" role="status">
      <span class="animate-pulse">●●●</span> {{ t(WORKING[`${!!turn.text}`]) }}
    </p>
    <p v-if="turn.status === 'error' && turn.error" class="mt-1 text-sm text-error" role="alert">
      ✗ {{ t(`errors.${turn.error.code}`, turn.error.params) }}
    </p>
    <p v-if="turn.status === 'stopped'" class="mt-1 text-sm opacity-70">{{ t('ai-assistant.chat.stopped') }}</p>
  </article>
</template>
