<script setup lang="ts">
import { GROUPS, type PortalPlugin } from './catalog';
import InstallButton from './InstallButton.vue';
import PluginIcon from './PluginIcon.vue';

/** One plugin in the grid: its picture, icon, name, group and what it does; a click opens its page. */
const { plugin } = defineProps<{ plugin: PortalPlugin }>();
</script>

<template>
  <article class="card">
    <a class="card-link" :href="`#/${plugin.id}`">
      <img v-if="plugin.picture" class="picture" :src="plugin.picture" :alt="`${plugin.name} in Ovaro`" loading="lazy" />
      <span v-else class="picture initial" aria-hidden="true"><PluginIcon :name="plugin.icon" /></span>
      <span class="body">
        <span class="name"><PluginIcon :name="plugin.icon" />{{ plugin.name }}</span>
        <span class="badges">
          <span class="badge">{{ GROUPS[plugin.group] ?? plugin.group }}</span>
          <span class="badge quiet">{{ plugin.version }}</span>
        </span>
        <span class="description">{{ plugin.description }}</span>
      </span>
    </a>
    <div class="card-actions"><InstallButton :plugin="plugin" /></div>
  </article>
</template>
