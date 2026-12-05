<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { FieldValue, PluginContext, TableColumn, TableRow, Workspace } from '@/plugin-api';
import { OvAvatar, OvButton, OvChip, OvIcon, OvIconButton, OvInput, OvPopover, OvSelect } from '@/shared/ui';
import { run } from './run';

/** One cell, edited in place with the control of its column type; changes go through `table.setCell`. */
const { ctx, tableId, row, column } = defineProps<{ ctx: PluginContext; tableId: string; row: TableRow; column: TableColumn }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const value = computed(() => row.values[column.id]);
const text = computed(() => (value.value == null ? '' : String(value.value)));
const open = shallowRef(false);
const option = computed(() => column.options?.find((o) => o.id === value.value));
const people = computed(() => [{ value: '', label: '—' }, ...Object.values(ws.value.users).map((u) => ({ value: u.id, label: u.name }))]);
const person = computed(() => ws.value.users[text.value]);

const set = (v: FieldValue) => {
  if (v !== (value.value ?? null)) {
    void run(ctx, 'table.setCell', { id: tableId, rowId: row.id, columnId: column.id, value: v });
  }
};
const fromInput = (e: Event) => (e.target as HTMLInputElement).value;
function setNumber(e: Event) {
  const raw = fromInput(e).trim();
  set(raw === '' || !Number.isFinite(Number(raw)) ? null : Number(raw));
}
</script>

<template>
  <OvInput
    v-if="column.type === 'number'"
    type="number"
    variant="plain"
    :model-value="text"
    :aria-label="column.name"
    class="text-right"
    @change="setNumber"
  />
  <OvInput
    v-else-if="column.type === 'date'"
    type="date"
    variant="plain"
    :model-value="text"
    :aria-label="column.name"
    @change="set(fromInput($event) || null)"
  />
  <OvInput
    v-else-if="column.type === 'checkbox'"
    type="checkbox"
    :model-value="!!value"
    :aria-label="column.name"
    class="mx-2"
    @update:model-value="set(!!$event)"
  />
  <span v-else-if="column.type === 'url'" class="flex items-center">
    <OvInput type="url" variant="plain" :model-value="text" :aria-label="column.name" @change="set(fromInput($event).trim() || null)" />
    <OvButton
      v-if="/^https?:\/\//i.test(text)"
      variant="bare"
      :href="text"
      target="_blank"
      rel="noopener noreferrer"
      :aria-label="t('tables.openLink')"
      class="px-1 opacity-60 hover:opacity-100"
    >
      <OvIcon name="external" :size="14" />
    </OvButton>
  </span>
  <span v-else-if="column.type === 'person'" class="flex items-center gap-1.5 px-1">
    <OvAvatar :name="person?.name" :color="person?.color" size="xs" />
    <OvSelect
      :model-value="text"
      :options="people"
      :label="column.name"
      size="sm"
      class="min-w-0 flex-1"
      @update:model-value="set($event || null)"
    />
  </span>
  <OvPopover v-else-if="column.type === 'select'" v-model:open="open" :width="220" :label="column.name">
    <template #trigger="{ toggle }">
      <OvButton variant="bare" class="flex min-h-7 w-full items-center px-1.5 text-left" :aria-label="column.name" @click="toggle">
        <OvChip v-if="option" :color="option.color">{{ option.name }}</OvChip>
      </OvButton>
    </template>
    <div class="flex flex-col gap-0.5 p-1">
      <OvButton
        v-for="o in column.options ?? []"
        :key="o.id"
        variant="bare"
        class="flex items-center justify-between rounded-md px-2 py-1 text-left hover:bg-base-200"
        @click="
          set(o.id);
          open = false;
        "
      >
        <OvChip :color="o.color">{{ o.name }}</OvChip>
        <OvIcon v-if="o.id === value" name="check" :size="14" />
      </OvButton>
      <p v-if="!column.options?.length" class="px-2 py-1 text-xs opacity-60">{{ t('tables.noOptions') }}</p>
      <OvIconButton
        v-if="value != null"
        size="xs"
        :label="t('tables.clear')"
        @click="
          set(null);
          open = false;
        "
      >
        <OvIcon name="close" />
      </OvIconButton>
    </div>
  </OvPopover>
  <OvInput v-else variant="plain" :model-value="text" :aria-label="column.name" @change="set(fromInput($event) || null)" />
</template>
