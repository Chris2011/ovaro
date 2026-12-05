<script setup lang="ts">
/**
 * Message box. Errors are announced at once (`alert`), everything else politely (`status`). `inverse` stands out
 * from the page in both themes: light on dark, dark on light.
 */
const { tone = 'info', icon } = defineProps<{ tone?: 'info' | 'success' | 'error' | 'inverse'; icon?: string }>();

const TONES = {
  info: 'alert-info alert-soft',
  success: 'alert-success alert-soft',
  error: 'alert-error alert-soft',
  inverse: 'border-base-content bg-base-content text-base-100',
} as const;
const ROLES = { info: 'status', success: 'status', error: 'alert', inverse: 'status' } as const;
</script>

<template>
  <div class="alert" :class="TONES[tone]" :role="ROLES[tone]">
    <span v-if="icon" aria-hidden="true">{{ icon }}</span>
    <div class="flex-1"><slot /></div>
    <slot name="actions" />
  </div>
</template>
