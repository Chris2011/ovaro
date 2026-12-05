<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { COLORS, newId, type EnumOption, type PluginContext, type TableColumn } from '@/plugin-api';
import { OvButton, OvColorDot, OvIcon, OvIconButton, OvInput, OvPopover, OvSelect } from '@/shared/ui';
import { run } from './run';
import { COLUMN_TYPES, type ColumnType } from './table';

/** A column header: its name; the menu renames, retypes, edits select options, sorts and deletes the column. */
const { ctx, tableId, column, sorted } = defineProps<{
  ctx: PluginContext;
  tableId: string;
  column: TableColumn;
  sorted?: 'asc' | 'desc';
}>();
const emit = defineEmits<{ sort: [dir: 'asc' | 'desc'] }>();
const { t } = useI18n();
const open = shallowRef(false);
const newOption = shallowRef('');
const types = computed(() => COLUMN_TYPES.map((x) => ({ value: x, label: t(`tables.types.${x}`) })));
const ICON: Record<ColumnType, string> = {
  text: 'note',
  number: 'hash',
  select: 'circle-dot',
  date: 'calendar',
  person: 'user',
  checkbox: 'check-circle',
  url: 'link',
};

const update = (patch: Record<string, unknown>) => run(ctx, 'table.updateColumn', { id: tableId, columnId: column.id, ...patch });
const setOptions = (options: EnumOption[]) => update({ options });
const options = () => column.options ?? [];

function addOption() {
  const name = newOption.value.trim();
  if (name) {
    void setOptions([...options(), { id: newId(), name, color: COLORS[(options().length * 4) % COLORS.length]!, enabled: true }]);
    newOption.value = '';
  }
}
function nextColor(o: EnumOption) {
  const color = COLORS[(COLORS.indexOf(o.color) + 1) % COLORS.length]!;
  void setOptions(options().map((x) => (x.id === o.id ? { ...x, color } : x)));
}
function rename(o: EnumOption, name: string) {
  if (name.trim() && name !== o.name) {
    void setOptions(options().map((x) => (x.id === o.id ? { ...x, name: name.trim() } : x)));
  }
}
function remove() {
  open.value = false;
  void run(ctx, 'table.deleteColumn', { id: tableId, columnId: column.id });
}
</script>

<template>
  <OvPopover v-model:open="open" :width="280" :label="column.name">
    <template #trigger="{ toggle }">
      <OvButton variant="bare" class="flex w-full items-center gap-1.5 px-2 py-2 text-left font-medium" @click="toggle">
        <OvIcon :name="ICON[column.type]" :size="14" class="shrink-0 opacity-60" />
        <span class="truncate">{{ column.name || t('tables.untitledColumn') }}</span>
        <OvIcon v-if="sorted" :name="sorted === 'asc' ? 'arrow-up' : 'arrow-down'" :size="12" class="shrink-0" />
      </OvButton>
    </template>
    <div class="flex flex-col gap-2 p-2">
      <OvInput
        :model-value="column.name"
        size="sm"
        :aria-label="t('tables.columnName')"
        :placeholder="t('tables.columnName')"
        @change="update({ name: ($event.target as HTMLInputElement).value })"
      />
      <OvSelect
        :model-value="column.type"
        :options="types"
        :label="t('tables.columnType')"
        size="sm"
        @update:model-value="update({ type: $event })"
      />
      <template v-if="column.type === 'select'">
        <p class="text-xs font-medium opacity-70">{{ t('tables.options') }}</p>
        <div v-for="o in column.options ?? []" :key="o.id" class="flex items-center gap-1">
          <OvButton variant="bare" class="p-1" :aria-label="t('tables.color')" @click="nextColor(o)"
            ><OvColorDot :color="o.color"
          /></OvButton>
          <OvInput
            :model-value="o.name"
            variant="plain"
            size="sm"
            :aria-label="t('tables.optionName')"
            @change="rename(o, ($event.target as HTMLInputElement).value)"
          />
          <OvIconButton size="xs" :label="t('tables.deleteOption')" @click="setOptions(options().filter((x) => x.id !== o.id))">
            <OvIcon name="close" />
          </OvIconButton>
        </div>
        <OvInput
          v-model="newOption"
          size="sm"
          :aria-label="t('tables.addOption')"
          :placeholder="t('tables.addOption')"
          @keydown.enter.prevent="addOption"
        />
      </template>
      <div class="flex gap-1 border-t border-base-300 pt-2">
        <OvButton size="xs" variant="ghost" @click="emit('sort', 'asc')"><OvIcon name="arrow-up" />{{ t('tables.sortAsc') }}</OvButton>
        <OvButton size="xs" variant="ghost" @click="emit('sort', 'desc')"><OvIcon name="arrow-down" />{{ t('tables.sortDesc') }}</OvButton>
      </div>
      <OvButton size="xs" variant="ghost" class="justify-start" @click="remove"
        ><OvIcon name="delete" />{{ t('tables.deleteColumn') }}</OvButton
      >
    </div>
  </OvPopover>
</template>
