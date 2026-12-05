<script setup lang="ts" generic="T extends string | number | boolean">
/**
 * The base input of the library. Text field by default (`type="password"` hides what is typed, e.g. a key);
 * `variant="bare"` drops the frame, e.g. for the search line of a dialog; `variant="plain"` looks like plain text
 * (inline editing). Date, time, number, email and url fields use the browser's own pickers. With `type="radio"`,
 * `"checkbox"` or `"range"` it is a plain input that OvRadio, OvToggle or OvRange styles (a checkbox binds a boolean).
 * `file` picks files (no v-model; listen to `change`). Other attributes go to the <input>.
 */
const model = defineModel<T>();
const {
  variant = 'default',
  type = 'text',
  size = 'md',
} = defineProps<{
  variant?: 'default' | 'bare' | 'plain';
  type?: 'text' | 'search' | 'password' | 'email' | 'url' | 'number' | 'date' | 'time' | 'radio' | 'checkbox' | 'range' | 'file';
  size?: 'sm' | 'md';
}>();

// Full class names per type, variant and size: looked up, not assembled (Tailwind needs full names).
const FIELD = { md: 'input w-full', sm: 'input input-sm w-full' } as const;
const PLAIN_TYPES = ['radio', 'checkbox', 'range', 'file'];
const VARIANTS = {
  default: '',
  bare: 'input-ghost rounded-none border-0 border-b border-base-300 px-5 py-7 text-lg focus:outline-none',
  plain: '',
} as const;
const PLAIN =
  'w-full min-w-0 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 outline-none hover:border-base-300 focus:border-primary focus:bg-base-100';
</script>

<template>
  <input v-if="type === 'file'" type="file" />
  <input
    v-else
    v-model="model"
    :type="type"
    :class="variant === 'plain' ? PLAIN : [PLAIN_TYPES.includes(type) ? '' : FIELD[size], VARIANTS[variant]]"
  />
</template>
