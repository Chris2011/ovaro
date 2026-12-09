<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { errorText, tr } from '@/shared/i18n/i18n';
import type { PluginInfo, PluginState } from './host';
import { pluginIcon } from './pluginPackage';
import { OvBadge, OvButton, OvCard, OvIcon } from '@/shared/ui';
import { useServices } from '@/app/services';
import { navItems } from '@/shell/slots';

const { plugin, showDetails = false } = defineProps<{ plugin: PluginInfo; showDetails?: boolean }>();
const emit = defineEmits<{ toggle: [id: string, enabled: boolean] }>();
const { run } = useServices();
const { t } = useI18n();

const STATE_TONE: Record<PluginState, 'success' | 'neutral' | 'error'> = {
  active: 'success',
  inactive: 'neutral',
  disabled: 'neutral',
  error: 'error',
};

const active = computed(() => plugin.state === 'active');
/** Where the plugin's own page is, if it has one. */
const page = computed(() => navItems.find((i) => i.pluginId === plugin.manifest.id)?.to);
</script>

<template>
  <OvCard as="li" :data-testid="`plugin-${plugin.manifest.id}`">
    <div class="flex flex-wrap items-center gap-3">
      <OvIcon :name="pluginIcon(plugin.manifest.icon)" :size="22" class="text-primary" />
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="font-medium">{{ tr(plugin.manifest.name) }}</h3>
          <OvBadge :tone="STATE_TONE[plugin.state]">{{ t(`plugins.state.${plugin.state}`) }}</OvBadge>
          <OvBadge :tone="plugin.manifest.builtin ? 'primary' : 'neutral'">{{
            t(plugin.manifest.builtin ? 'plugins.builtin' : 'plugins.community')
          }}</OvBadge>
        </div>
        <p v-if="plugin.manifest.description" class="text-sm opacity-70">{{ tr(plugin.manifest.description) }}</p>
        <p v-if="showDetails" class="text-xs opacity-60">
          {{ plugin.manifest.id }} · {{ t('plugins.version', { version: plugin.manifest.version }) }}
        </p>
        <p v-if="plugin.error" class="mt-1 text-sm text-error">{{ errorText(plugin.error) }}</p>
      </div>
      <OvButton v-if="page" variant="ghost" size="sm" :to="page" :data-testid="`plugin-open-${plugin.manifest.id}`">{{
        t('plugins.open')
      }}</OvButton>
      <OvButton v-if="!plugin.manifest.builtin" variant="ghost" size="sm" @click="run('plugins.uninstall', { id: plugin.manifest.id })">{{
        t('plugins.install.uninstall')
      }}</OvButton>
      <OvButton :variant="active ? 'default' : 'primary'" @click="emit('toggle', plugin.manifest.id, !active)">
        {{ active ? t('plugins.disable') : t('plugins.enable') }}
      </OvButton>
    </div>
  </OvCard>
</template>
