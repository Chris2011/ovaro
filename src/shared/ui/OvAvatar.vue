<script setup lang="ts">
import { computed } from 'vue';
import { bgOf } from './colors';

/** A person as a round badge with their initials in their colour. Empty `name`: the "unassigned" outline. */
const { name, color, size = 'sm' } = defineProps<{ name?: string; color?: string; size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' }>();

const SIZES = {
  xs: 'size-5 text-[9px]',
  sm: 'size-6 text-[10px]',
  md: 'size-8 text-xs',
  lg: 'size-12 text-base',
  xl: 'size-20 text-2xl',
} as const;
const initials = computed(() =>
  (name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join(''),
);
</script>

<template>
  <span
    v-if="name"
    class="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white select-none"
    :class="[SIZES[size], bgOf(color)]"
    :title="name"
    >{{ initials }}</span
  >
  <span
    v-else
    class="inline-flex shrink-0 rounded-full border border-dashed border-base-content/40"
    :class="SIZES[size]"
    aria-hidden="true"
  />
</template>
