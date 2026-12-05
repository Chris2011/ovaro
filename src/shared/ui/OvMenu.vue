<script setup lang="ts">
/** List of OvMenuItem entries, vertical by default. */
const { direction = 'vertical' } = defineProps<{ direction?: 'vertical' | 'horizontal' }>();

const DIRECTIONS = { vertical: 'w-full flex-nowrap', horizontal: 'menu-horizontal gap-1 p-0' } as const;
</script>

<template>
  <ul class="menu" :class="DIRECTIONS[direction]">
    <slot />
  </ul>
</template>
