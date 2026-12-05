<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef } from 'vue';
import { OvAvatar, OvButton, OvTextarea } from '@/shared/ui';
import { useWorkspaceStore } from '@/workspace/workspaceStore';

/**
 * A Markdown text field where "@" plus letters offers people; picking one inserts `@[Name](user:<id>)`
 * (rendered as a mention, and the person gets notified). Mod+Enter emits `submit`.
 */
const model = defineModel<string>({ required: true });
const {
  label,
  placeholder,
  rows = 3,
  variant = 'default',
} = defineProps<{ label: string; placeholder?: string; rows?: number; variant?: 'default' | 'plain' }>();
const emit = defineEmits<{ submit: []; blur: [] }>();
const store = useWorkspaceStore();
const root = useTemplateRef<HTMLElement>('root');
const mention = shallowRef<{ start: number; query: string } | undefined>();
const selected = shallowRef(0);

const people = computed(() => {
  const q = mention.value?.query.toLowerCase();
  if (q === undefined) {
    return [];
  }
  return Object.values(store.ws.users)
    .filter((u) => u.name.toLowerCase().includes(q))
    .slice(0, 6);
});

const area = () => root.value?.querySelector('textarea');

function onInput() {
  const el = area();
  if (!el) {
    return;
  }
  const before = model.value.slice(0, el.selectionStart);
  const m = /(^|\s)@([\p{L}\d]{0,20})$/u.exec(before);
  mention.value = m ? { start: before.length - m[2]!.length - 1, query: m[2]! } : undefined;
  selected.value = 0;
}

async function pick(index: number) {
  const user = people.value[index];
  const el = area();
  if (!user || !mention.value || !el) {
    return;
  }
  const end = el.selectionStart;
  const insert = `@[${user.name}](user:${user.id}) `;
  const caret = mention.value.start + insert.length;
  model.value = model.value.slice(0, mention.value.start) + insert + model.value.slice(end);
  mention.value = undefined;
  await nextTick();
  el.focus();
  el.setSelectionRange(caret, caret);
}

function onKey(e: KeyboardEvent) {
  if (mention.value && people.value.length) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      selected.value = (selected.value + (e.key === 'ArrowDown' ? 1 : -1) + people.value.length) % people.value.length;
      return;
    }
    if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      void pick(selected.value);
      return;
    }
    if (e.key === 'Escape') {
      e.stopPropagation();
      mention.value = undefined;
      return;
    }
  }
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    emit('submit');
  }
}
</script>

<template>
  <div ref="root" class="relative">
    <OvTextarea
      v-model="model"
      :rows="rows"
      autogrow
      :variant="variant"
      :aria-label="label"
      :placeholder="placeholder"
      @input="onInput"
      @keydown="onKey"
      @blur="emit('blur')"
    />
    <div
      v-if="mention && people.length"
      role="listbox"
      class="absolute top-full left-2 z-30 mt-1 w-64 rounded-box border border-base-300 bg-base-100 p-1 shadow-xl"
    >
      <OvButton
        v-for="(u, i) in people"
        :key="u.id"
        variant="bare"
        role="option"
        :aria-selected="i === selected"
        class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm"
        :class="i === selected ? 'bg-base-200' : ''"
        @mousedown.prevent="pick(i)"
      >
        <OvAvatar :name="u.name" :color="u.color" size="xs" />{{ u.name }}
      </OvButton>
    </div>
  </div>
</template>
