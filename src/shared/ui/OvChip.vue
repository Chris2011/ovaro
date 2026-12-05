<script setup lang="ts">
import { chipOf } from './colors';
import OvButton from './OvButton.vue';
import OvIcon from './OvIcon.vue';

/** A small coloured pill: a tag, a field option, a status. With `removeLabel` it gets an × that emits `remove`. */
const { color, removeLabel } = defineProps<{ color?: string; removeLabel?: string }>();
const emit = defineEmits<{ remove: [] }>();
</script>

<template>
  <span
    class="inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap"
    :class="chipOf(color)"
  >
    <span class="truncate"><slot /></span>
    <OvButton
      v-if="removeLabel"
      variant="bare"
      class="-mr-1 rounded-full opacity-60 hover:opacity-100"
      :aria-label="removeLabel"
      @click.stop="emit('remove')"
    >
      <OvIcon name="close" :size="12" />
    </OvButton>
  </span>
</template>
