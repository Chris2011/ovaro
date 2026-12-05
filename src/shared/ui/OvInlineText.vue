<script setup lang="ts">
import { shallowRef, watch } from 'vue';
import { splitPastedLines } from './pastedLines';
import OvInput from './OvInput.vue';

/**
 * Text that is edited where it stands (task names, section titles): looks like text, is an input. `commit` fires on
 * Enter or when it loses focus with a changed value; Escape restores the old value. With a `lines` listener, pasting
 * several lines keeps the first here (committed) and hands the others over, e.g. to become new tasks below.
 */
const {
  value,
  label,
  placeholder,
  size = 'md',
  strike = false,
  onLines,
} = defineProps<{
  value: string;
  label: string;
  placeholder?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  strike?: boolean;
  /** Declared as a prop (`@lines`) so the paste is only split where someone takes the other lines. */
  onLines?: (lines: string[]) => void;
}>();
const emit = defineEmits<{ commit: [value: string]; enter: [] }>();
const draft = shallowRef(value);
watch(
  () => value,
  (v) => (draft.value = v),
);

const SIZES = { sm: 'text-sm', md: 'text-sm', lg: 'text-lg font-medium', xl: 'text-2xl font-semibold' } as const;

function commit() {
  if (draft.value !== value) {
    emit('commit', draft.value);
  }
}
function onEnter(e: KeyboardEvent) {
  if (e.isComposing) {
    return;
  }
  commit();
  emit('enter');
}
function onPaste(e: ClipboardEvent) {
  const lines = onLines ? splitPastedLines(e.clipboardData?.getData('text/plain') ?? '') : [];
  if (lines.length < 2) {
    return;
  }
  e.preventDefault();
  const input = e.target as HTMLInputElement;
  const start = input.selectionStart ?? draft.value.length;
  draft.value = draft.value.slice(0, start) + lines[0] + draft.value.slice(input.selectionEnd ?? start);
  commit();
  onLines!(lines.slice(1));
}
function cancel(e: KeyboardEvent) {
  draft.value = value;
  (e.target as HTMLInputElement).blur();
}
</script>

<template>
  <OvInput
    v-model="draft"
    variant="plain"
    :aria-label="label"
    :placeholder="placeholder"
    :class="[SIZES[size], { 'line-through opacity-60': strike }]"
    @blur="commit"
    @keydown.enter.prevent="onEnter"
    @paste="onPaste"
    @keydown.escape.stop="cancel"
  />
</template>
