<script setup lang="ts">
import { computed } from 'vue';
import OvInput from './OvInput.vue';

/** Slider for a number: a OvInput of type range with the slider look. `label` is the accessible name. */
const model = defineModel<number>({ required: true });
const { min, max, step = 1, label } = defineProps<{ min: number; max: number; step?: number; label: string }>();

// The input speaks text; the slider's users want a number.
const text = computed({ get: () => String(model.value), set: (value: string) => (model.value = Number(value)) });
</script>

<template>
  <OvInput v-model="text" type="range" class="range range-primary range-sm w-full" :min="min" :max="max" :step="step" :aria-label="label" />
</template>
