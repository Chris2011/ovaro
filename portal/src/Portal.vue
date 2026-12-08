<script setup lang="ts">
import { useEventListener } from '@vueuse/core';
import { computed, onMounted, shallowRef } from 'vue';
import logo from '../../src/shell/logo.svg';
import { DOWNLOAD_URL, GROUPS, loadCatalog, type PortalPlugin } from './catalog';
import PluginCard from './PluginCard.vue';
import PluginPage from './PluginPage.vue';

/** The plugin portal: the plugins to install in Ovaro, searchable and by group – and a page for each (`#/<id>`). */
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

const groups = computed(() => ['all', ...Object.keys(GROUPS).filter((id) => plugins.value.some((p) => p.group === id))]);
const shown = computed(() => {
  const term = search.value.trim().toLowerCase();
  return plugins.value.filter(
    (p) => (group.value === 'all' || p.group === group.value) && (!term || `${p.name} ${p.description}`.toLowerCase().includes(term)),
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
    <a class="open" :href="DOWNLOAD_URL">Get Ovaro</a>
  </header>
  <main v-if="current">
    <PluginPage :plugin="current" />
  </main>
  <main v-else>
    <h1>Plugins for Ovaro</h1>
    <p class="lead">
      Add what your team needs to Ovaro: more views, goals and reports, pages and tables, connections to other tools. To install one, copy
      its address and paste it in Ovaro under <em>More › Plugins › Available</em> – Ovaro shows what it asks for before anything runs.
    </p>
    <div class="tools">
      <input v-model="search" type="search" placeholder="Search plugins …" aria-label="Search plugins" />
      <div class="filters" role="group" aria-label="Group">
        <button v-for="id in groups" :key="id" type="button" :aria-pressed="group === id" @click="group = id">
          {{ id === 'all' ? 'All' : GROUPS[id] }}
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
  <footer>
    Ovaro is free and open source (Apache-2.0). Write your own plugin:
    <a href="https://github.com/Chris2011/ovaro/blob/main/plugins/README.md">plugins/README.md</a> in the repository.
  </footer>
</template>
