<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef } from 'vue';
import { OvAvatar, OvButton, OvTextarea } from '@/shared/ui';
import { findTasks, taskLink, taskNumber } from '@/workspace/taskRefs';
import { useWorkspaceStore } from '@/workspace/workspaceStore';

/**
 * A Markdown text field where "@" plus letters offers people – picking one inserts `@[Name](user:<id>)` (rendered as a
 * mention, and the person gets notified) – and "#" plus a number or words offers tasks – picking one inserts
 * `[#123 Name](task:<id>)` (a link; the task lists where it is mentioned). Mod+Enter emits `submit`.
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
const mention = shallowRef<{ kind: '@' | '#'; start: number; query: string } | undefined>();
const selected = shallowRef(0);

/** What "@" or "#" offers: people, or tasks with their number. */
const options = computed(() => {
  const m = mention.value;
  if (!m) {
    return [];
  }
  if (m.kind === '#') {
    // "#" alone may start a heading: tasks show from the first letter or digit on
    return m.query === ''
      ? []
      : findTasks(store.ws, m.query).map((task) => ({ id: task.id, label: task.name, number: taskNumber(task), insert: taskLink(task) }));
  }
  const q = m.query.toLowerCase();
  return Object.values(store.ws.users)
    .filter((u) => u.name.toLowerCase().includes(q))
    .slice(0, 6)
    .map((u) => ({ id: u.id, label: u.name, color: u.color, insert: `@[${u.name}](user:${u.id})` }));
});

const area = () => root.value?.querySelector('textarea');

function onInput() {
  const el = area();
  if (!el) {
    return;
  }
  const before = model.value.slice(0, el.selectionStart);
  const m = /(^|\s)([@#])([\p{L}\d]{0,20})$/u.exec(before);
  mention.value = m ? { kind: m[2] as '@' | '#', start: before.length - m[3]!.length - 1, query: m[3]! } : undefined;
  selected.value = 0;
}

async function pick(index: number) {
  const option = options.value[index];
  const el = area();
  if (!option || !mention.value || !el) {
    return;
  }
  const end = el.selectionStart;
  const insert = `${option.insert} `;
  const caret = mention.value.start + insert.length;
  model.value = model.value.slice(0, mention.value.start) + insert + model.value.slice(end);
  mention.value = undefined;
  await nextTick();
  el.focus();
  el.setSelectionRange(caret, caret);
}

function onKey(e: KeyboardEvent) {
  if (mention.value && options.value.length) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      selected.value = (selected.value + (e.key === 'ArrowDown' ? 1 : -1) + options.value.length) % options.value.length;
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
      v-if="mention && options.length"
      role="listbox"
      class="absolute top-full left-2 z-30 mt-1 w-64 rounded-box border border-base-300 bg-base-100 p-1 shadow-xl"
    >
      <OvButton
        v-for="(o, i) in options"
        :key="o.id"
        :data-testid="`mention-option-${o.id}`"
        variant="bare"
        role="option"
        :aria-selected="i === selected"
        class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm"
        :class="i === selected ? 'bg-base-200' : ''"
        @mousedown.prevent="pick(i)"
      >
        <span v-if="'number' in o" class="shrink-0 font-mono text-xs opacity-60">{{ o.number }}</span>
        <OvAvatar v-else :name="o.label" :color="o.color" size="xs" />
        <span class="truncate">{{ o.label }}</span>
      </OvButton>
    </div>
  </div>
</template>
