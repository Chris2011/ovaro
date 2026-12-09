<script setup lang="ts">
import OvInput from './OvInput.vue';

/** A checkbox with its visible label, e.g. "Don't ask again" in a dialog. For a setting that acts at once use OvToggle. */
const model = defineModel<boolean>({ required: true });
const { label } = defineProps<{ label: string }>();
</script>

<template>
  <label class="flex cursor-pointer items-center gap-2">
    <OvInput v-model="model" type="checkbox" class="checkbox checkbox-sm checkbox-primary" />
    <span class="text-sm">{{ label }}</span>
  </label>
</template>
