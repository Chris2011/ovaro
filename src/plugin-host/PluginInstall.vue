<script setup lang="ts">
import { useFileDialog } from '@vueuse/core';
import { computed, onMounted, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { useServices } from '@/app/services';
import { navItems } from '@/shell/slots';
import { OvButton, OvIcon, OvInput } from '@/shared/ui';
import { loadCatalog, type CatalogEntry } from './externalPlugins';
import PluginConsent from './PluginConsent.vue';
import { pluginIcon, type PackageManifest } from './pluginPackage';
import { matchesSearch } from './pluginSearch';
import { usePluginList } from './usePluginList';

/**
 * Install plugins that do not ship with Ovaro: from the catalog (`public/plugins/catalog.json`), from the URL of a
 * plugin's ES module, or from a .js file. Plugins run with the app's rights – only install what you trust.
 */
const { search = '' } = defineProps<{ search?: string }>();
const { t } = useI18n();
const { run } = useServices();
const { plugins } = usePluginList();
// a link /plugins?install=<url> (the plugin portal with ?app=) fills in the address; installing stays the user's click
const linked = useRoute().query.install;
const url = shallowRef(typeof linked === 'string' ? linked : '');
const catalog = shallowRef<CatalogEntry[]>([]);
const found = computed(() => catalog.value.filter((e) => matchesSearch(search, e.name, e.description, e.id)));
const installed = (id: string) => plugins.value.some((p) => p.manifest.id === id);

onMounted(async () => {
  catalog.value = await loadCatalog(`${import.meta.env.BASE_URL}plugins/catalog.json`).catch(() => []);
});

/** Where an installed plugin's own page is, if it has one. */
const pageOf = (id: string) => navItems.find((i) => i.pluginId === id)?.to;

/** The plugin waiting for the user's yes: from an address (with what its manifest.json says) or a file. */
const pending = shallowRef<{ source: string; declared?: PackageManifest; file?: File }>();
const asking = shallowRef(false);

async function installUrl(target = url.value) {
  const r = await run<{ declared?: PackageManifest }>('plugins.inspect', { url: target });
  if (r.ok) {
    pending.value = { source: target, declared: r.value.declared };
    asking.value = true;
  }
}

const { open: pickFile, onChange } = useFileDialog({ accept: '.js,.mjs', multiple: false, reset: true });
onChange((files) => {
  const file = files?.[0];
  if (file) {
    pending.value = { source: file.name, file };
    asking.value = true;
  }
});

async function install() {
  const p = pending.value;
  if (!p) {
    return;
  }
  const d = p.declared;
  const r = p.file
    ? await run('plugins.installFile', { file: p.file })
    : await run('plugins.install', {
        url: p.source,
        ...(d ? { expect: { id: d.id, version: d.version, permissions: d.permissions } } : {}),
      });
  if (r.ok && !p.file) {
    url.value = '';
  }
}
</script>

<template>
  <section class="rounded-box border border-base-300 p-5" data-testid="plugin-install">
    <h2 class="mb-1 font-semibold">{{ t('plugins.install.title') }}</h2>
    <p class="mb-3 flex items-start gap-1.5 text-sm text-warning">
      <OvIcon name="shield" class="mt-0.5" />{{ t('plugins.install.warning') }}
    </p>
    <p v-if="catalog.length && !found.length" class="mb-4 opacity-70">{{ t('plugins.noMatch', { search }) }}</p>
    <ul v-if="found.length" class="mb-4 grid gap-2 sm:grid-cols-2">
      <li v-for="entry in found" :key="entry.id" class="flex items-start gap-3 rounded-box bg-base-200 p-3">
        <OvIcon :name="pluginIcon(entry.icon)" :size="20" class="mt-0.5 text-primary" />
        <div class="min-w-0 flex-1">
          <p class="font-medium">
            {{ entry.name }} <span class="text-xs opacity-60">{{ entry.version }} · {{ entry.author }}</span>
          </p>
          <p class="text-xs opacity-70">{{ entry.description }}</p>
        </div>
        <OvButton v-if="pageOf(entry.id)" size="xs" :to="pageOf(entry.id)" :data-testid="`catalog-open-${entry.id}`">{{
          t('plugins.open')
        }}</OvButton>
        <OvButton
          size="xs"
          :variant="installed(entry.id) ? 'ghost' : 'primary'"
          :disabled="installed(entry.id)"
          :data-testid="`catalog-${entry.id}`"
          @click="installUrl(entry.url)"
        >
          {{ installed(entry.id) ? t('plugins.install.installed') : t('plugins.install.install') }}
        </OvButton>
      </li>
    </ul>
    <form class="flex flex-wrap gap-2" @submit.prevent="installUrl()">
      <OvInput
        v-model="url"
        type="url"
        size="sm"
        class="max-w-md"
        :placeholder="t('plugins.install.urlPlaceholder')"
        :aria-label="t('plugins.install.url')"
      />
      <OvButton size="sm" variant="primary" :disabled="!url.trim()" @click="installUrl()">{{ t('plugins.install.install') }}</OvButton>
      <OvButton size="sm" @click="pickFile()"><OvIcon name="upload" />{{ t('plugins.install.file') }}</OvButton>
    </form>
    <PluginConsent v-if="pending" v-model:open="asking" :source="pending.source" :declared="pending.declared" @install="install" />
  </section>
</template>
