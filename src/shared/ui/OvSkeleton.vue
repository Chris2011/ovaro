<script setup lang="ts">
/** A pulsing placeholder while content loads. Size it with classes (`h-4 w-32`); `circle` makes it round. */
const { circle = false } = defineProps<{ circle?: boolean }>();
</script>

<template>
  <div class="skeleton shrink-0" :class="circle ? 'rounded-full' : 'rounded-field'" aria-hidden="true" />
</template>
