<script setup lang="ts" generic="T extends string">
/**
 * Dropdown on the native <select>: keyboard, screen readers and the iPad picker work out of the box,
 * and it scales to long lists. It is as wide as the chosen value, not as the longest option. `label` is the accessible
 * name; other attributes go to the <select>.
 */
export interface SelectOption<V extends string> {
  value: V;
  label: string;
}

const model = defineModel<T>({ required: true });
const { options, label, size = 'md' } = defineProps<{ options: SelectOption<T>[]; label: string; size?: 'sm' | 'md' }>();

const SIZES = { sm: 'select-sm', md: '' } as const;
</script>

<template>
  <select v-model="model" class="select w-auto [field-sizing:content]" :class="SIZES[size]" :aria-label="label">
    <option v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</option>
  </select>
</template>
