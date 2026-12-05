<script setup lang="ts">
import { computed, useId } from 'vue';
import OvButton from './OvButton.vue';

/**
 * Clickable card with a fixed layout: icon, title, description and a small meta line.
 * Built on OvButton (bare): a real button element, or a link with `to`/`href`. The content comes in as props,
 * so the markup inside stays valid (only <span>s) and screen readers get the title as name and the
 * description as description.
 */
const {
  title,
  icon,
  description,
  meta,
  accent,
  muted = false,
  to,
  href,
} = defineProps<{
  title: string;
  /** Emoji or short symbol, decorative. */
  icon?: string;
  description?: string;
  /** Small uppercase footer line, e.g. a status. */
  meta?: string;
  /** Colour of the stripe on the left edge (any CSS colour). */
  accent?: string;
  /** Shown dimmed, e.g. for something not available yet. Still clickable. */
  muted?: boolean;
  /** Makes the card a router link … */
  to?: string;
  /** … or a plain link. Without either it is a button (listen to `click`). */
  href?: string;
}>();

const id = useId();
// Separate ids, so screen readers read "description, meta" with a pause instead of one glued string.
const describedBy = computed(() => [description && `${id}-desc`, meta && `${id}-meta`].filter(Boolean).join(' ') || undefined);
</script>

<template>
  <OvButton
    variant="bare"
    :to="to"
    :href="href"
    class="card relative w-full overflow-hidden border border-base-300 bg-base-100 text-left transition hover:-translate-y-0.5 hover:shadow-lg focus-visible:-translate-y-0.5"
    :class="{ 'opacity-70': muted }"
    :aria-labelledby="`${id}-title`"
    :aria-describedby="describedBy"
  >
    <span v-if="accent" class="absolute inset-y-0 left-0 w-1.5" :style="{ background: accent }" aria-hidden="true" />
    <span class="card-body w-full items-start gap-1 p-5">
      <span v-if="icon" class="text-4xl" aria-hidden="true">{{ icon }}</span>
      <span :id="`${id}-title`" class="mt-2 block font-display text-xl font-semibold">{{ title }}</span>
      <span v-if="description" :id="`${id}-desc`" class="block opacity-70">{{ description }}</span>
      <span v-if="meta" :id="`${id}-meta`" class="mt-auto block pt-3 text-xs font-medium tracking-wide uppercase opacity-70">{{
        meta
      }}</span>
    </span>
  </OvButton>
</template>
