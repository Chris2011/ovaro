<script setup lang="ts">
defineProps<{ title: string; subtitle?: string }>();
</script>

<template>
  <header class="mb-6">
    <h1 class="font-display text-3xl font-semibold sm:text-4xl">
      <slot name="title">{{ title }}</slot>
    </h1>
    <p v-if="subtitle" class="mt-2 text-lg opacity-70">{{ subtitle }}</p>
  </header>
</template>
