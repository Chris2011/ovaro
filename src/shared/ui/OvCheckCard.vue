<script setup lang="ts">
import OvInput from './OvInput.vue';

/** Large checkbox option with a title and a hint – one of several that may all be chosen. */
const model = defineModel<boolean>({ required: true });
const { title, hint } = defineProps<{ title: string; hint?: string }>();

const LOOKS = {
  true: 'border-primary bg-accent text-accent-content',
  false: 'border-base-300',
} as const;
</script>

<template>
  <label class="flex cursor-pointer gap-3 rounded-box border p-4" :class="LOOKS[`${model}`]">
    <OvInput v-model="model" type="checkbox" class="checkbox checkbox-sm checkbox-primary mt-1" />
    <span>
      <span class="block font-medium">{{ title }}</span>
      <span v-if="hint" class="text-sm opacity-70">{{ hint }}</span>
    </span>
  </label>
</template>
