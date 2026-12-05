<script setup lang="ts" generic="T extends string">
import OvRadio from './OvRadio.vue';

/** Large radio option with a title and a hint. Several cards with the same `name` form one group. */
const model = defineModel<T>({ required: true });
const { value, name, title, hint } = defineProps<{ value: T; name: string; title: string; hint?: string }>();
</script>

<template>
  <label
    class="flex cursor-pointer gap-3 rounded-box border p-4"
    :class="model === value ? 'border-primary bg-accent text-accent-content' : 'border-base-300'"
  >
    <OvRadio v-model="model" :name="name" :value="value" class="mt-1" />
    <span>
      <span class="block font-medium">{{ title }}</span>
      <span v-if="hint" class="text-sm opacity-70">{{ hint }}</span>
    </span>
  </label>
</template>
