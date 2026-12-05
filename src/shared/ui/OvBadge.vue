<script setup lang="ts">
const { tone = 'neutral' } = defineProps<{ tone?: 'neutral' | 'success' | 'error' | 'primary' }>();

const TONES = {
  neutral: 'badge-ghost',
  success: 'badge-success badge-soft',
  error: 'badge-error badge-soft',
  primary: 'badge-primary badge-soft',
} as const;
</script>

<template>
  <span class="badge badge-sm font-medium" :class="TONES[tone]"><slot /></span>
</template>
