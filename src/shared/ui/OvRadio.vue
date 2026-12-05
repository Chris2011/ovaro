<script setup lang="ts" generic="T extends string">
import OvInput from './OvInput.vue';

/** Radio button: a OvInput with `type="radio"` and the radio look. Radios with the same `name` form one group; other attributes go to the input element. */
const model = defineModel<T>({ required: true });
const { value, name, size = 'sm' } = defineProps<{ value: T; name: string; size?: 'sm' | 'md' }>();

const SIZES = { sm: 'radio-sm', md: '' } as const;
</script>

<template>
  <OvInput v-model="model" type="radio" class="radio radio-primary" :class="SIZES[size]" :name="name" :value="value" />
</template>
