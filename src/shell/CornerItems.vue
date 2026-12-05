<script setup lang="ts">
import { computed } from 'vue';
import { byOrder } from '@/shared/contributions';
import { cornerItems } from './cornerItems';

/** The plugins' corner items, bottom right; the empty space around them lets clicks through to the page. */
const items = computed(() => byOrder(cornerItems));
</script>

<template>
  <div v-if="items.length" class="pointer-events-none fixed right-3 bottom-20 z-20 flex flex-col items-end gap-2 sm:right-4 sm:bottom-4">
    <div v-for="item in items" :key="item.id" class="pointer-events-auto">
      <component :is="item.component" v-bind="item.props" />
    </div>
  </div>
</template>
