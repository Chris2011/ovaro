<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import GlossaryTerm from '@/glossary/GlossaryTerm.vue';
import PluginGroupSection from './PluginGroupSection.vue';
import { usePluginList } from './usePluginList';
import { useSettings } from '@/settings/settingsStore';
import { OvPageHeader } from '@/shared/ui';
import PluginInstall from './PluginInstall.vue';

const { t } = useI18n();
const DEMO = import.meta.env.MODE === 'demo';
const settings = useSettings();
const { plugins, groups, setEnabled, setPackageEnabled } = usePluginList();
</script>

<template>
  <section class="mx-auto max-w-5xl px-6 py-6">
    <OvPageHeader :title="t('plugins.title')" :subtitle="t('plugins.subtitle')">
      <template #title>
        <GlossaryTerm id="plugin">{{ t('plugins.title') }}</GlossaryTerm>
      </template>
    </OvPageHeader>
    <div class="space-y-8" data-testid="plugin-list">
      <PluginGroupSection
        v-for="g in groups"
        :key="g.id"
        :group="g"
        :show-details="settings.mode === 'pro'"
        @toggle="setEnabled"
        @toggle-package="setPackageEnabled"
      />
    </div>
    <p v-if="!plugins.length" class="opacity-70">{{ t('plugins.empty') }}</p>
    <!-- the demo on the web installs nothing: its plugins are built in -->
    <PluginInstall v-if="!DEMO" class="mt-8" />
  </section>
</template>
