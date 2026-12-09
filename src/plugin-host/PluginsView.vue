<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import GlossaryTerm from '@/glossary/GlossaryTerm.vue';
import PluginGroupSection from './PluginGroupSection.vue';
import { usePluginList } from './usePluginList';
import { useSettings } from '@/settings/settingsStore';
import { tr } from '@/shared/i18n/i18n';
import { OvButton, OvInput, OvPageHeader, OvTabs } from '@/shared/ui';
import PluginInstall from './PluginInstall.vue';
import { matchesSearch } from './pluginSearch';

/** Two tabs: the plugins this Ovaro has, and the ones it can install (the catalog, an address, a file); one search for both. */
const { t } = useI18n();
// the demo on the web installs nothing (its plugins are built in); locally (`npm run dev`) it may
const CAN_INSTALL = import.meta.env.MODE !== 'demo' || import.meta.env.DEV;
const settings = useSettings();
const { plugins, groups, setEnabled, setPackageEnabled } = usePluginList();
const query = useRoute().query;
// a link with ?install= (the plugin portal) or ?tab=available opens the second tab
const tab = shallowRef<'installed' | 'available'>(CAN_INSTALL && (query.install || query.tab === 'available') ? 'available' : 'installed');
const search = shallowRef('');
const found = computed(() =>
  groups.value
    .map((g) => ({
      ...g,
      plugins: g.plugins.filter(({ manifest: m }) => matchesSearch(search.value, tr(m.name), m.description && tr(m.description), m.id)),
    }))
    .filter((g) => g.plugins.length),
);
</script>

<template>
  <section class="mx-auto max-w-5xl px-6 py-6">
    <OvPageHeader :title="t('plugins.title')" :subtitle="t('plugins.subtitle')">
      <template #title>
        <GlossaryTerm id="plugin">{{ t('plugins.title') }}</GlossaryTerm>
      </template>
    </OvPageHeader>
    <OvInput
      v-model="search"
      type="search"
      size="sm"
      class="mb-4 max-w-md"
      :placeholder="t('plugins.search')"
      :aria-label="t('plugins.search')"
      data-testid="plugin-search"
    />
    <OvTabs
      v-if="CAN_INSTALL"
      v-model="tab"
      class="mb-6"
      :label="t('plugins.title')"
      :items="[
        { value: 'installed', label: t('plugins.tabs.installed'), icon: 'check', count: plugins.length },
        { value: 'available', label: t('plugins.tabs.available'), icon: 'download' },
      ]"
    />
    <template v-if="tab === 'installed'">
      <div class="space-y-8" data-testid="plugin-list">
        <PluginGroupSection
          v-for="g in found"
          :key="g.id"
          :group="g"
          :filtered="!!search.trim()"
          :show-details="settings.mode === 'pro'"
          @toggle="setEnabled"
          @toggle-package="setPackageEnabled"
        />
      </div>
      <p v-if="!plugins.length" class="opacity-70">{{ t('plugins.empty') }}</p>
      <p v-else-if="!found.length" class="opacity-70">
        {{ t('plugins.noMatch', { search }) }}
        <OvButton v-if="CAN_INSTALL" variant="bare" class="text-primary underline" @click="tab = 'available'">{{
          t('plugins.searchAvailable')
        }}</OvButton>
      </p>
    </template>
    <PluginInstall v-else :search="search" />
  </section>
</template>
