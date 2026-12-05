<script setup lang="ts">
/** A progress bar (native `<progress>`, so screen readers get the value): `value` of `max`, named by `label`. */
const { value, max, label } = defineProps<{ value: number; max: number; label: string }>();
</script>

<template>
  <progress class="progress progress-primary w-full" :value="value" :max="max" :aria-label="label" />
</template>
