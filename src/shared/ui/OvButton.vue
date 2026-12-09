<script setup lang="ts">
import { computed } from 'vue';

/**
 * The one button of the library: every other clickable component builds on it.
 * With `to` it renders a router link, with `href` a plain link – same look.
 * `variant="bare"` keeps only the element (button or link) without the `btn` look, for clickable
 * things that look different (card, menu row, text link). For icon-only buttons use OvIconButton.
 * `loading` shows a spinner before the label and blocks the button (not the link) while its own job runs.
 */
const {
  variant = 'default',
  size = 'md',
  block = false,
  square = false,
  loading = false,
  to,
  href,
} = defineProps<{
  variant?: 'default' | 'primary' | 'success' | 'error' | 'ghost' | 'outline' | 'bare';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  block?: boolean;
  /** Same width as height, e.g. for a single icon. */
  square?: boolean;
  loading?: boolean;
  to?: string;
  href?: string;
}>();

// Full class names per variant and size, so Tailwind finds them; "bare" has no button look at all.
const VARIANTS = {
  default: 'btn',
  primary: 'btn btn-primary',
  success: 'btn btn-success',
  error: 'btn btn-error',
  ghost: 'btn btn-ghost',
  outline: 'btn btn-outline',
  bare: '',
} as const;
const SIZES = { xs: 'btn-xs', sm: 'btn-sm', md: '', lg: 'btn-lg' } as const;

const classes = computed(() => [VARIANTS[variant], SIZES[size], { 'btn-block': block, 'btn-square': square }]);
</script>

<template>
  <RouterLink v-if="to" :to="to" :class="classes"><slot /></RouterLink>
  <a v-else-if="href" :href="href" :class="classes"><slot /></a>
  <button v-else type="button" :class="classes" :disabled="loading || undefined" :aria-busy="loading || undefined">
    <span v-if="loading" class="loading loading-xs loading-spinner text-primary" aria-hidden="true" /><slot />
  </button>
</template>
