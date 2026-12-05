<script setup lang="ts">
/** Bordered surface for content. For a clickable card use OvCardButton. */
const { as = 'div' } = defineProps<{ as?: 'div' | 'li' | 'section' | 'article' }>();
</script>

<template>
  <component :is="as" class="card relative overflow-hidden border border-base-300 bg-base-100">
    <div class="card-body gap-3 p-5">
      <slot />
    </div>
  </component>
</template>
