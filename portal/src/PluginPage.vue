<script setup lang="ts">
import { computed } from 'vue';
import { renderMarkdown } from '@/shared/ui/markdown';
import { GROUPS, PERMISSIONS, pluginAddress, type PortalPlugin } from './catalog';
import InstallButton from './InstallButton.vue';
import PluginIcon from './PluginIcon.vue';

/** A plugin's own page: picture, what it does, its README and the way to install it. */
const { plugin } = defineProps<{ plugin: PortalPlugin }>();
// renderMarkdown escapes everything first; only its own tags and safe links come out
const html = computed(() => renderMarkdown(plugin.readme));
</script>

<template>
  <article class="page">
    <p><a href="#/">← All plugins</a></p>
    <h2 class="name"><PluginIcon :name="plugin.icon" />{{ plugin.name }}</h2>
    <p class="badges">
      <span class="badge">{{ GROUPS[plugin.group] ?? plugin.group }}</span>
      <span class="badge quiet">Version {{ plugin.version }}</span>
      <span v-if="plugin.author" class="badge quiet">by {{ plugin.author }}</span>
    </p>
    <p class="lead">{{ plugin.description }}</p>
    <p class="actions">
      <InstallButton :plugin="plugin" />
      <code class="address">{{ pluginAddress(plugin) }}</code>
    </p>
    <p class="hint">
      In Ovaro: <em>More › Plugins › Available</em>, paste the address, <em>Install</em>. Plugins run with the app’s rights – install only
      what you trust.
    </p>
    <p v-if="plugin.permissions">
      <strong>It asks for:</strong>
      {{ plugin.permissions.length ? plugin.permissions.map((p) => PERMISSIONS[p] ?? p).join(', ') : 'no special rights' }}
    </p>
    <img v-if="plugin.picture" class="shot" :src="plugin.picture" :alt="`${plugin.name} in Ovaro`" />
    <!-- eslint-disable-next-line vue/no-v-html -->
    <div v-if="plugin.readme" class="readme" v-html="html" />
  </article>
</template>
