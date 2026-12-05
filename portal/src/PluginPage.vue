<script setup lang="ts">
import { computed } from 'vue';
import { renderMarkdown } from '@/shared/ui/markdown';
import { installLink, PACKAGES, PERMISSIONS, type PortalPlugin } from './catalog';

/** A plugin's own page: picture, what it does, its README and the way to get it. */
const { plugin } = defineProps<{ plugin: PortalPlugin }>();
// renderMarkdown escapes everything first; only its own tags and safe links come out
const html = computed(() => renderMarkdown(plugin.readme));
</script>

<template>
  <article class="page">
    <p><a href="#/">← All plugins</a></p>
    <h2>{{ plugin.name }}</h2>
    <p class="badges">
      <span class="badge">{{ PACKAGES[plugin.package] ?? plugin.package }}</span>
      <span class="badge quiet">Version {{ plugin.version }}</span>
      <span v-if="plugin.author" class="badge quiet">by {{ plugin.author }}</span>
    </p>
    <p class="lead">{{ plugin.description }}</p>
    <p class="actions">
      <a class="button" :href="installLink(plugin)">{{ plugin.source === 'builtin' ? 'Open the Plugins page' : 'Install in Ovaro' }}</a>
      <span class="hint">{{
        plugin.source === 'builtin'
          ? 'Comes with Ovaro – switch it on or off under More › Plugins.'
          : 'Opens Ovaro with its address filled in; you install it there with one click. Plugins run with the app’s rights – install only what you trust.'
      }}</span>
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
