<script setup lang="ts">
import type { CustomField, FieldValue } from '@/plugin-api';
import { OvInput, OvSelect } from '@/shared/ui';

/** A simple editor for one field value of a portfolio row: number, option, date, checkbox or text. */
const { field, value, label } = defineProps<{ field: CustomField; value?: FieldValue; label: string }>();
const emit = defineEmits<{ change: [value: FieldValue] }>();
const read = (e: Event) => (e.target as HTMLInputElement).value;
</script>

<template>
  <OvSelect
    v-if="field.type === 'enum'"
    size="sm"
    :model-value="typeof value === 'string' ? value : ''"
    :label="label"
    :options="[{ value: '', label: '–' }, ...field.options.filter((o) => o.enabled).map((o) => ({ value: o.id, label: o.name }))]"
    @update:model-value="(v) => emit('change', v || null)"
  />
  <OvInput
    v-else-if="field.type === 'checkbox'"
    type="checkbox"
    :model-value="value === true"
    :aria-label="label"
    @update:model-value="(v) => emit('change', !!v)"
  />
  <OvInput
    v-else-if="['number', 'currency', 'percent'].includes(field.type)"
    type="number"
    size="sm"
    class="w-28"
    :model-value="typeof value === 'number' ? value : ''"
    :aria-label="label"
    @change="(e: Event) => emit('change', read(e) === '' ? null : Number(read(e)))"
  />
  <OvInput
    v-else-if="field.type === 'date'"
    type="date"
    size="sm"
    :model-value="typeof value === 'string' ? value : ''"
    :aria-label="label"
    @change="(e: Event) => emit('change', read(e) || null)"
  />
  <OvInput
    v-else
    size="sm"
    class="min-w-32"
    :model-value="typeof value === 'string' ? value : ''"
    :aria-label="label"
    @change="(e: Event) => emit('change', read(e) || null)"
  />
</template>
