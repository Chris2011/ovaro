<script setup lang="ts">
import { shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { OvButton, OvTextarea } from '@/shared/ui';

/** The message field: Enter sends, Shift+Enter starts a new line; while an answer is written, "Stop" ends it. */
const { busy } = defineProps<{ busy: boolean }>();
const emit = defineEmits<{ send: [text: string]; stop: [] }>();
const { t } = useI18n();

const text = shallowRef('');
function send(): void {
  if (!busy && text.value.trim()) {
    emit('send', text.value);
    text.value = '';
  }
}
function onKey(event: KeyboardEvent): void {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    send();
  }
}
</script>

<template>
  <form class="flex items-end gap-2 border-t border-base-300 p-3" @submit.prevent="send">
    <OvTextarea
      v-model="text"
      :aria-label="t('ai-assistant.chat.message')"
      :placeholder="t('ai-assistant.chat.placeholder')"
      data-testid="ai-input"
      @keydown="onKey"
    />
    <!-- Same width for both, so the field does not jump. -->
    <OvButton v-if="busy" class="min-w-24" data-testid="ai-stop" @click="emit('stop')">{{ t('ai-assistant.chat.stop') }}</OvButton>
    <OvButton v-else variant="primary" class="min-w-24" :disabled="!text.trim()" data-testid="ai-send" @click="send">
      {{ t('ai-assistant.chat.send') }}
    </OvButton>
  </form>
</template>
