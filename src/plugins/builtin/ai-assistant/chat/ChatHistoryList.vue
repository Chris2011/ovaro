<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { OvButton, OvDialog, OvIconButton, OvInput } from '@/shared/ui';
import { groupByDay, type ChatHistory } from '../history';
import { clock, dayLabel } from './time';

/** Earlier chats by day, searchable; a click opens one. Each can be deleted, all at once after asking. */
const { history } = defineProps<{ history: ChatHistory }>();
const emit = defineEmits<{ open: [] }>();
const { t, locale } = useI18n();

const search = shallowRef('');
const confirming = shallowRef(false);
const day = (time: number) => dayLabel(time, locale.value, t('ai-assistant.chat.today'), t('ai-assistant.chat.yesterday'));
const groups = computed(() => groupByDay(history.state.sessions, search.value, day));
const questions = (turns: { role: string }[]) => turns.filter((turn) => turn.role === 'user').length;
const LOOKS = { true: 'border-primary', false: 'border-base-300' } as const;

function open(id: string): void {
  history.open(id);
  emit('open');
}
function clearAll(): void {
  history.clear();
  confirming.value = false;
}
</script>

<template>
  <div class="flex min-h-0 grow flex-col gap-3 overflow-y-auto p-3" data-testid="ai-history">
    <OvInput
      v-model="search"
      type="search"
      :placeholder="t('ai-assistant.chat.searchHistory')"
      :aria-label="t('ai-assistant.chat.searchHistory')"
    />
    <section v-for="group in groups" :key="group.day" class="space-y-2">
      <h3 class="text-sm font-semibold">{{ group.day }}</h3>
      <div
        v-for="session in group.sessions"
        :key="session.id"
        class="flex items-center gap-2 rounded-box border p-2"
        :class="LOOKS[`${session.id === history.state.currentId}`]"
      >
        <OvButton variant="bare" class="min-w-0 grow text-start" data-testid="ai-history-open" @click="open(session.id)">
          <span class="block truncate">{{ session.title }}</span>
          <span class="block text-xs opacity-70">
            {{ clock(session.updated, locale) }} ·
            {{ t('ai-assistant.chat.questions', { count: questions(session.turns) }, questions(session.turns)) }} ·
            {{ session.model }}
          </span>
        </OvButton>
        <OvIconButton size="sm" :label="t('ai-assistant.chat.delete')" @click="history.remove(session.id)">🗑</OvIconButton>
      </div>
    </section>
    <p v-if="!groups.length" class="text-sm opacity-70">
      {{ search ? t('ai-assistant.chat.noMatches') : t('ai-assistant.chat.noChats') }}
    </p>
    <div v-if="history.state.sessions.some((s) => s.turns.length)">
      <OvButton size="sm" variant="ghost" class="text-error" data-testid="ai-clear-history" @click="confirming = true">
        {{ t('ai-assistant.chat.clearHistory') }}
      </OvButton>
    </div>
    <OvDialog v-model:open="confirming" :label="t('ai-assistant.chat.clearHistory')" :close-label="t('ai-assistant.wizard.close')">
      <div class="space-y-4 p-5">
        <p>{{ t('ai-assistant.chat.confirmClear') }}</p>
        <div class="flex justify-end gap-2">
          <OvButton @click="confirming = false">{{ t('ai-assistant.wizard.cancel') }}</OvButton>
          <OvButton variant="error" data-testid="ai-clear-confirm" @click="clearAll">{{ t('ai-assistant.chat.clearHistory') }}</OvButton>
        </div>
      </div>
    </OvDialog>
  </div>
</template>
