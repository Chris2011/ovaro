<script setup lang="ts">
import OvSkeleton from './OvSkeleton.vue';

/**
 * Placeholder rows for a list that is still loading: a round check, a name of varying length and a short tail.
 * `label` is read to screen readers ("Loading …").
 */
const { rows = 5, label } = defineProps<{ rows?: number; label?: string }>();
const WIDTHS = ['w-3/5', 'w-2/5', 'w-1/2', 'w-2/3', 'w-1/3'];
</script>

<template>
  <div :role="label ? 'status' : undefined" :aria-label="label" data-testid="skeleton-rows">
    <div v-for="i in rows" :key="i" class="flex items-center gap-3 border-b border-base-200 px-2 py-2.5">
      <OvSkeleton circle class="size-4" />
      <OvSkeleton class="h-3.5" :class="WIDTHS[(i - 1) % WIDTHS.length]" />
      <OvSkeleton class="ml-auto h-3.5 w-14" />
    </div>
  </div>
</template>
