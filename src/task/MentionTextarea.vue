<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef } from 'vue';
import { OvAvatar, OvButton, OvTextarea } from '@/shared/ui';
import { tr } from '@/shared/i18n/i18n';
import { linkSourceAt, type LinkOption, type LinkSource } from './linkSources';
import { findTasks, taskLink, taskNumber } from '@/workspace/taskRefs';
import { useWorkspaceStore } from '@/workspace/workspaceStore';

/**
 * A Markdown text field where "@" plus letters offers people – picking one inserts `@[Name](user:<id>)` (rendered as a
 * mention, and the person gets notified) – and "#" plus a number or words offers tasks – picking one inserts
 * `[#123 Name](task:<id>)` (a link; the task lists where it is mentioned). Plugins add more behind a prefix, e.g. "#gh"
 * for GitHub issues, grouped by project. Mod+Enter emits `submit`.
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
const mention = shallowRef<{ kind: '@' | '#'; start: number; query: string; source?: LinkSource } | undefined>();
const selected = shallowRef(0);
/** The list opens upwards where there is no room below, e.g. in the comment field at the bottom of the pane. */
const upwards = shallowRef(false);

/** One row of the list. `group`: heading; `number`: a task or issue, otherwise a person. */
type Option = Pick<LinkOption, 'id' | 'label' | 'insert'> & Partial<LinkOption> & { color?: string };
// shortcut: at most this many rows in the page; typing on narrows the list
const MAX_LINKS = 100;

/** What "@" or "#" offers: people, tasks with their number, or what a plugin's prefix stands for. */
const options = computed((): Option[] => {
  const m = mention.value;
  if (!m) {
    return [];
  }
  if (m.source) {
    return m.source.find(m.query.trim()).slice(0, MAX_LINKS);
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
  // the field's own text: the model may follow a moment later
  const before = el.value.slice(0, el.selectionStart);
  const link = linkSourceAt(before);
  const m = /(^|\s)([@#])([\p{L}\d]{0,20})$/u.exec(before);
  mention.value = link
    ? { kind: '#', ...link }
    : m
      ? { kind: m[2] as '@' | '#', start: before.length - m[3]!.length - 1, query: m[3]! }
      : undefined;
  selected.value = 0;
  const box = el.getBoundingClientRect();
  const below = window.innerHeight - box.bottom;
  upwards.value = below < 280 && box.top > below;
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
      void nextTick(() => root.value?.querySelector('[role="option"][aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }));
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
      class="absolute left-2 z-30 max-h-64 overflow-y-auto rounded-box border border-base-300 bg-base-100 p-1 shadow-xl"
      :class="[upwards ? 'bottom-full mb-1' : 'top-full mt-1', mention.source ? 'w-80 max-w-[max(100%,14rem)]' : 'w-64']"
    >
      <template v-for="(o, i) in options" :key="o.id">
        <p
          v-if="o.group && o.group !== options[i - 1]?.group"
          role="presentation"
          class="truncate px-2 pt-1.5 pb-0.5 text-[11px] font-semibold tracking-wide uppercase opacity-50"
        >
          {{ o.group }}
        </p>
        <OvButton
          :data-testid="`mention-option-${o.id}`"
          variant="bare"
          role="option"
          :aria-selected="i === selected"
          class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm"
          :class="i === selected ? 'bg-base-200' : ''"
          @mousedown.prevent="pick(i)"
        >
          <span v-if="o.number !== undefined" class="shrink-0 font-mono text-xs opacity-60">{{ o.number }}</span>
          <OvAvatar v-else :name="o.label" :color="o.color" size="xs" />
          <span class="truncate" :class="o.done && 'line-through opacity-60'">{{ o.label }}</span>
        </OvButton>
      </template>
    </div>
    <p
      v-else-if="mention?.source && !mention.query.trim()"
      role="status"
      class="absolute left-2 z-30 w-80 max-w-full rounded-box border border-base-300 bg-base-100 p-3 text-sm shadow-xl"
      :class="upwards ? 'bottom-full mb-1' : 'top-full mt-1'"
    >
      {{ tr(mention.source.empty) }}
    </p>
  </div>
</template>
