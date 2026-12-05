<script setup lang="ts">
import { computed, nextTick, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { OvButton } from '@/shared/ui';
import type { Conversation } from '../conversation';
import type { ChatTurn } from '../history';
import AssistantTurn from './AssistantTurn.vue';
import { clock, dayLabel, sameDay } from './time';

/** The conversation, with a line between days; empty, a few questions to start with. Follows new text. */
const { turns, now, conversation } = defineProps<{ turns: ChatTurn[]; now: number; conversation: Conversation }>();
const emit = defineEmits<{ ask: [question: string] }>();
const { t, locale } = useI18n();

const QUICK = computed(() => [1, 2, 3, 4].map((index) => t(`ai-assistant.chat.quick${index}`)));
const list = useTemplateRef<HTMLElement>('list');
watch(
  () => turns.map((turn) => turn.text.length + (turn.thinking?.length ?? 0) + (turn.status ?? '') + (turn.actions?.length ?? 0)).join(),
  () => nextTick(() => list.value?.scrollTo({ top: list.value.scrollHeight })),
  { immediate: true },
);
const day = (time: number) => dayLabel(time, locale.value, t('ai-assistant.chat.today'), t('ai-assistant.chat.yesterday'));
</script>

<template>
  <div ref="list" class="flex min-h-0 grow flex-col gap-2 overflow-y-auto p-3" data-testid="ai-messages" aria-live="polite">
    <div v-if="!turns.length" class="m-auto flex max-w-md flex-col items-center gap-3 text-center">
      <span class="text-4xl" aria-hidden="true">✨</span>
      <p>{{ t('ai-assistant.chat.empty') }}</p>
      <div class="flex flex-wrap justify-center gap-2">
        <OvButton v-for="question in QUICK" :key="question" size="sm" variant="outline" @click="emit('ask', question)">
          {{ question }}
        </OvButton>
      </div>
    </div>
    <template v-for="(turn, index) in turns" :key="turn.id">
      <p
        v-if="index === 0 || !sameDay(turns[index - 1]!.createdAt, turn.createdAt)"
        class="flex items-center gap-2 text-xs opacity-60 before:h-px before:grow before:bg-base-300 after:h-px after:grow after:bg-base-300"
      >
        {{ day(turn.createdAt) }}
      </p>
      <div
        v-if="turn.role === 'user'"
        class="max-w-[85%] self-end rounded-box bg-primary px-3 py-2 text-primary-content"
        data-testid="ai-question"
      >
        <p class="text-xs opacity-80">{{ clock(turn.createdAt, locale) }}</p>
        <p class="break-words whitespace-pre-wrap">{{ turn.text }}</p>
      </div>
      <AssistantTurn v-else :turn="turn" :now="now" :conversation="conversation" />
    </template>
  </div>
</template>
