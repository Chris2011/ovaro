<script setup lang="ts">
import { bgOf } from './colors';

/** A square of a label colour, e.g. a project's colour in the sidebar. */
const { color, size = 'sm' } = defineProps<{ color?: string; size?: 'xs' | 'sm' | 'md' | 'lg' }>();
const SIZES = { xs: 'size-2 rounded-[2px]', sm: 'size-3 rounded-[3px]', md: 'size-5 rounded-md', lg: 'size-8 rounded-lg' } as const;
</script>

<template>
  <span class="inline-block shrink-0" :class="[SIZES[size], bgOf(color)]" aria-hidden="true" />
</template>
