<script setup lang="ts">
import OvButton from './OvButton.vue';

/** Square ghost button that shows only an icon. `label` is required: it is the accessible name and the tooltip. */
const { label, size = 'md' } = defineProps<{ label: string; size?: 'xs' | 'sm' | 'md' }>();

const ICON_SIZES = { xs: 'text-sm', sm: 'text-sm', md: 'text-lg' } as const;
</script>

<template>
  <OvButton variant="ghost" square :size="size" :aria-label="label" :title="label">
    <span aria-hidden="true" class="leading-none" :class="ICON_SIZES[size]"><slot /></span>
  </OvButton>
</template>
