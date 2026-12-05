<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { OvBadge, OvButton } from '@/shared/ui';
import type { Conversation } from '../conversation';
import type { ChatTurn } from '../history';

/**
 * The commands an answer asked to run: each with its title and arguments. While the answer waits, "Run" and "Decline";
 * afterwards how each went, and "Undo" while the project is as the assistant's step left it.
 */
const { turn, conversation } = defineProps<{ turn: ChatTurn; conversation: Conversation }>();
const { t } = useI18n();

const waiting = computed(() => turn.status === 'waiting');
const TONES = { proposed: 'primary', done: 'success', failed: 'error', declined: 'neutral' } as const;
const STATES = { proposed: '', done: 'done', failed: 'failed', declined: 'declined' } as const;
const args = (values: Record<string, unknown>) =>
  Object.entries(values)
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join(', ');
</script>

<template>
  <div class="mt-2 space-y-2 rounded-box bg-base-200 p-2 text-sm" data-testid="ai-actions">
    <p v-if="waiting" class="font-medium">{{ t('ai-assistant.actions.proposed') }}</p>
    <ul class="space-y-1">
      <li v-for="action in turn.actions" :key="action.id" class="flex flex-wrap items-center gap-2" data-testid="ai-action">
        <span class="font-medium">{{ t(conversation.commandTitle(action.command)) }}</span>
        <code v-if="Object.keys(action.arguments).length" class="text-xs opacity-80">{{ args(action.arguments) }}</code>
        <OvBadge v-if="STATES[action.state]" :tone="TONES[action.state]">{{ t(`ai-assistant.actions.${STATES[action.state]}`) }}</OvBadge>
        <span v-if="action.error" class="w-full text-xs text-error">{{ t(`errors.${action.error.code}`, action.error.params) }}</span>
      </li>
    </ul>
    <div v-if="waiting" class="flex gap-2">
      <OvButton size="sm" variant="primary" :disabled="conversation.busy.value" data-testid="ai-run" @click="conversation.confirm(turn)">
        {{ t('ai-assistant.actions.run') }}
      </OvButton>
      <OvButton size="sm" data-testid="ai-decline" @click="conversation.decline()">{{ t('ai-assistant.actions.decline') }}</OvButton>
    </div>
    <OvButton v-else-if="conversation.canUndo(turn)" size="sm" data-testid="ai-undo" @click="conversation.undo(turn)">
      {{ t('ai-assistant.actions.undo') }}
    </OvButton>
    <p v-else-if="turn.undone" class="text-xs opacity-70">{{ t('ai-assistant.actions.undone') }}</p>
  </div>
</template>
