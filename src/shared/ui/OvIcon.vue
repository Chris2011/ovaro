<script setup lang="ts">
import { computed } from 'vue';
import { ICONS } from './icons';

/**
 * An icon of the library's set by name (see icons.ts). Decorative by default; give `label` when it carries meaning.
 * `filled` fills the outline (a set favourite star).
 */
const { name, size = 16, label, filled = false } = defineProps<{ name: string; size?: number; label?: string; filled?: boolean }>();
const icon = computed(() => ICONS[name] ?? ICONS.circle!);
</script>

<template>
  <component
    :is="icon"
    :size="size"
    :stroke-width="1.8"
    :fill="filled ? 'currentColor' : 'none'"
    class="shrink-0"
    :aria-hidden="label ? undefined : 'true'"
    :aria-label="label"
    :role="label ? 'img' : undefined"
  />
</template>
