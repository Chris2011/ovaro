<script setup lang="ts">
import { PACKAGES, type PortalPlugin } from './catalog';

/** One plugin in the grid: its picture (or its initial), name, group and what it does; a click opens its page. */
const { plugin } = defineProps<{ plugin: PortalPlugin }>();
</script>

<template>
  <a class="card" :href="`#/${plugin.id}`">
    <img v-if="plugin.picture" class="picture" :src="plugin.picture" :alt="`${plugin.name} in Ovaro`" loading="lazy" />
    <span v-else class="picture initial" aria-hidden="true">{{ plugin.name.slice(0, 1) }}</span>
    <span class="body">
      <span class="name">{{ plugin.name }}</span>
      <span class="badges">
        <span class="badge">{{ PACKAGES[plugin.package] ?? plugin.package }}</span>
        <span class="badge quiet">{{ plugin.source === 'builtin' ? 'Comes with Ovaro' : 'Install' }} · {{ plugin.version }}</span>
      </span>
      <span class="description">{{ plugin.description }}</span>
    </span>
  </a>
</template>
