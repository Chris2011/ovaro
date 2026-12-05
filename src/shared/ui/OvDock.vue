<script setup lang="ts">
/** Bottom navigation bar for phones. Pass `items`; each is a router link with an icon and a label. */
export interface DockItem {
  to: string;
  label: string;
  icon: string;
  testId?: string;
}

const { items, label } = defineProps<{ items: DockItem[]; label: string }>();
</script>

<template>
  <nav class="dock dock-md z-30 border-t border-base-300 bg-base-100" :aria-label="label">
    <RouterLink v-for="item in items" :key="item.to" :to="item.to" :data-testid="item.testId" exact-active-class="dock-active text-primary">
      <span aria-hidden="true" class="text-xl leading-none">{{ item.icon }}</span>
      <span class="dock-label">{{ item.label }}</span>
    </RouterLink>
  </nav>
</template>
