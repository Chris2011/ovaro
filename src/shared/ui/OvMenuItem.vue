<script setup lang="ts">
import OvButton from './OvButton.vue';

/**
 * One entry of OvMenu. With `to` it is a router link (highlighted on its exact route), otherwise a button.
 * Both are a bare OvButton. Attributes such as `role`, `id` or `data-testid` go to the <li>.
 */
const { to, active = false } = defineProps<{ to?: string; active?: boolean }>();
const emit = defineEmits<{ select: [] }>();
</script>

<template>
  <li>
    <OvButton v-if="to" variant="bare" :to="to" exact-active-class="menu-active"><slot /></OvButton>
    <OvButton v-else variant="bare" tabindex="-1" :class="{ 'menu-active': active }" @click="emit('select')">
      <slot />
    </OvButton>
  </li>
</template>
