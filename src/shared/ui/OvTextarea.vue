<script setup lang="ts">
/**
 * A text field for several lines (native <textarea>), e.g. a comment. `rows` sets the minimum height; `autogrow`
 * grows it with the text (CSS field-sizing). `variant="plain"` looks like text until focused. Other attributes go to
 * the <textarea>, so give it an accessible name (`aria-label` or a <label for>).
 */
const model = defineModel<string>({ required: true });
const {
  rows = 2,
  autogrow = false,
  variant = 'default',
} = defineProps<{ rows?: number; autogrow?: boolean; variant?: 'default' | 'plain' }>();

const VARIANTS = {
  default: 'textarea w-full resize-none',
  plain:
    'w-full resize-none rounded-md border border-transparent bg-transparent px-1.5 py-1 outline-none hover:border-base-300 focus:border-primary',
} as const;
</script>

<template>
  <textarea v-model="model" :rows="rows" :class="[VARIANTS[variant], { '[field-sizing:content] max-h-[60vh]': autogrow }]" />
</template>
