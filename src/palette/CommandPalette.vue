<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { useServices } from '@/app/services';
import { OvDialog, OvIcon, OvInput, OvShortcut, OvButton } from '@/shared/ui';
import { useWorkspaceStore } from '@/workspace/workspaceStore';
import { paletteItems, type PaletteItem } from './paletteItems';

/**
 * The command bar (Mod+K): one field for everything – open tasks, projects, people, goals, pages; run any command;
 * create a task from the text. Inside a project its tasks are found first. Prefixes `>` `@` `#` `/` narrow it; Shift+Enter keeps it open (run several in a row).
 */
const { t } = useI18n();
const { commands, paletteOpen: open, paletteQuery, run } = useServices();
const store = useWorkspaceStore();
const route = useRoute();
const query = shallowRef('');
const selected = shallowRef(0);
// Commands live outside Vue: re-read `when` conditions each time the bar opens.
const version = shallowRef(0);

watch(open, (isOpen) => {
  if (isOpen) {
    query.value = paletteQuery.value;
    version.value++;
  }
});
watch(query, () => (selected.value = 0));

const items = computed(() => {
  void version.value;
  return paletteItems(store.ws, commands, query.value, route.name === 'project' ? String(route.params.id) : undefined);
});
/** Rows with their group heading in front of the first row of each group. */
const rows = computed(() =>
  items.value.map((item, i) => ({ item, index: i, heading: i === 0 || items.value[i - 1]!.group !== item.group ? item.group : undefined })),
);

async function choose(index: number, keepOpen = false) {
  const item: PaletteItem | undefined = items.value[index];
  if (!item) {
    return;
  }
  if (!keepOpen) {
    open.value = false;
  }
  await run(item.command, item.params);
  version.value++;
}

function move(step: number) {
  const last = items.value.length - 1;
  selected.value = Math.min(Math.max(selected.value + step, 0), Math.max(last, 0));
  document.getElementById(`palette-${selected.value}`)?.scrollIntoView({ block: 'nearest' });
}
</script>

<template>
  <OvDialog v-model:open="open" :label="t('palette.title')" :close-label="t('nav.close')" data-testid="palette">
    <OvInput
      v-if="open"
      v-model="query"
      variant="bare"
      autofocus
      :placeholder="t('palette.placeholder')"
      role="combobox"
      aria-expanded="true"
      aria-controls="palette-list"
      :aria-activedescendant="items[selected] ? `palette-${selected}` : undefined"
      data-testid="palette-input"
      @keydown.down.prevent="move(1)"
      @keydown.up.prevent="move(-1)"
      @keydown.enter.prevent="choose(selected, $event.shiftKey)"
    />
    <ul id="palette-list" role="listbox" class="max-h-[55vh] overflow-y-auto p-2" :aria-label="t('palette.title')">
      <template v-for="row in rows" :key="row.item.id">
        <li v-if="row.heading" role="presentation" class="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wide uppercase opacity-50">
          {{ t(`palette.groups.${row.heading}`) }}
        </li>
        <li :id="`palette-${row.index}`" role="option" :aria-selected="row.index === selected">
          <OvButton
            variant="bare"
            tabindex="-1"
            class="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm"
            :class="row.index === selected ? 'bg-primary/15' : 'hover:bg-base-200'"
            :data-testid="`palette-item-${row.item.id}`"
            @mouseenter="selected = row.index"
            @click="choose(row.index)"
          >
            <OvIcon :name="row.item.icon" :class="row.item.completed ? 'text-success' : 'opacity-60'" />
            <span class="min-w-0 flex-1 truncate" :class="{ 'line-through opacity-60': row.item.completed }">{{ row.item.label }}</span>
            <span v-if="row.item.hint" class="max-w-48 truncate text-xs opacity-50">{{ row.item.hint }}</span>
            <OvShortcut v-if="row.item.keys">{{ row.item.keys }}</OvShortcut>
          </OvButton>
        </li>
      </template>
      <li v-if="!items.length" class="px-3 py-6 text-center opacity-60">{{ t('palette.empty') }}</li>
    </ul>
    <p class="border-t border-base-300 px-5 py-2 text-xs opacity-60">{{ t('palette.hint') }}</p>
  </OvDialog>
</template>
