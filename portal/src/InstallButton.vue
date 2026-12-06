<script setup lang="ts">
import { useClipboard } from '@vueuse/core';
import { installLink, pluginAddress, type PortalPlugin } from './catalog';

/** Installs a plugin: copies its address (Ovaro installs it from there) – or, with `?app=`, opens that Ovaro with it. */
const { plugin } = defineProps<{ plugin: PortalPlugin }>();
const { copy, copied } = useClipboard({ legacy: true, copiedDuring: 2500 });
</script>

<template>
  <a v-if="installLink(plugin)" class="button" :href="installLink(plugin)">Install in Ovaro</a>
  <button v-else type="button" class="button" :aria-label="`Copy the address of ${plugin.name}`" @click="copy(pluginAddress(plugin))">
    {{ copied ? 'Copied' : 'Copy address' }}
  </button>
</template>
