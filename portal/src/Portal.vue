<script setup lang="ts">
import { useEventListener } from '@vueuse/core';
import { computed, onMounted, shallowRef } from 'vue';
import logo from '../../src/shell/logo.svg';
import { appUrl, loadCatalog, PACKAGES, type PortalPlugin } from './catalog';
import PluginCard from './PluginCard.vue';
import PluginPage from './PluginPage.vue';

/** The plugin portal: every plugin of Ovaro, searchable and by group – and a page for each (`#/<id>`). */
const plugins = shallowRef<PortalPlugin[]>([]);
const state = shallowRef<'loading' | 'ready' | 'failed'>('loading');
const search = shallowRef('');
const group = shallowRef('all');

onMounted(async () => {
  try {
    plugins.value = await loadCatalog();
    state.value = 'ready';
  } catch {
    state.value = 'failed';
  }
});

const groups = computed(() => ['all', ...Object.keys(PACKAGES).filter((id) => plugins.value.some((p) => p.package === id))]);
const shown = computed(() => {
  const term = search.value.trim().toLowerCase();
  return plugins.value.filter(
    (p) => (group.value === 'all' || p.package === group.value) && (!term || `${p.name} ${p.description}`.toLowerCase().includes(term)),
  );
});

const readRoute = () => decodeURIComponent(location.hash.replace(/^#\/?/, ''));
const route = shallowRef(readRoute());
const current = computed(() => plugins.value.find((p) => p.id === route.value));
useEventListener(window, 'hashchange', () => {
  route.value = readRoute();
  window.scrollTo(0, 0);
});
</script>

<template>
  <header>
    <a class="brand" href="#/"><img :src="logo" alt="" width="40" height="40" /><span>Ovaro</span><span class="section">Plugins</span></a>
    <a class="open" :href="appUrl()">Open Ovaro</a>
  </header>
  <main v-if="current">
    <PluginPage :plugin="current" />
  </main>
  <main v-else>
    <h1>Plugins for Ovaro</h1>
    <p class="lead">
      Almost everything in Ovaro is a plugin: the views, Home, goals, the AI, the guide … Those that come with Ovaro are switched on and off
      under <em>More › Plugins</em>; the others install from there with one click.
    </p>
    <div class="tools">
      <input v-model="search" type="search" placeholder="Search plugins …" aria-label="Search plugins" />
      <div class="filters" role="group" aria-label="Group">
        <button v-for="id in groups" :key="id" type="button" :aria-pressed="group === id" @click="group = id">
          {{ id === 'all' ? 'All' : PACKAGES[id] }}
        </button>
      </div>
    </div>
    <p v-if="state === 'loading'" class="note">Loading …</p>
    <p v-else-if="state === 'failed'" class="note">The plugin list could not be loaded.</p>
    <p v-else-if="route" class="note">There is no plugin “{{ route }}”.</p>
    <p v-else-if="!shown.length" class="note">No plugin matches.</p>
    <div class="grid">
      <PluginCard v-for="plugin in shown" :key="plugin.id" :plugin="plugin" />
    </div>
  </main>
  <footer>Ovaro is free and open source (Apache-2.0). Write your own plugin: see CONTRIBUTING.md in the repository.</footer>
</template>
