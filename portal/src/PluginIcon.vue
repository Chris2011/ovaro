<script setup lang="ts">
import { computed } from 'vue';
import { ICONS } from '@/shared/ui/icons';

/** A plugin's icon – the app's icon of that name, or the general plugin icon. */
const { name } = defineProps<{ name?: string }>();
const icon = computed(() => ICONS[name ?? ''] ?? ICONS.plugin!);
</script>

<template>
  <component :is="icon" class="plugin-icon" :size="22" :stroke-width="1.8" aria-hidden="true" />
</template>
