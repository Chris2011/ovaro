<script setup lang="ts">
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PackageId } from './packages';
import PluginCard from './PluginCard.vue';
import type { PluginGroup } from './usePluginList';
import { OvButton } from '@/shared/ui';

/** One package (or the shared plugins) on the plugins page; a package can be switched as a whole. */
const { group, showDetails = false } = defineProps<{
  group: PluginGroup;
  showDetails?: boolean;
  /** Only some of the package's plugins are here (a search): it cannot be switched as a whole. */
  filtered?: boolean;
}>();
const emit = defineEmits<{ toggle: [id: string, enabled: boolean]; togglePackage: [pkg: PackageId, enabled: boolean] }>();
const { t } = useI18n();
const headingId = useId();

const anyActive = computed(() => group.plugins.some((p) => p.state === 'active'));
</script>

<template>
  <section :aria-labelledby="headingId" :data-testid="`package-${group.id}`">
    <div class="mb-3 flex flex-wrap items-end gap-3">
      <div class="min-w-0 flex-1">
        <h2 :id="headingId" class="font-display text-xl font-semibold">{{ t(`plugins.packages.${group.id}.name`) }}</h2>
        <p class="text-sm opacity-70">{{ t(`plugins.packages.${group.id}.text`) }}</p>
      </div>
      <OvButton v-if="group.id !== 'shared' && !filtered" size="sm" variant="outline" @click="emit('togglePackage', group.id, !anyActive)">
        {{ anyActive ? t('plugins.packageDisable') : t('plugins.packageEnable') }}
      </OvButton>
    </div>
    <ul class="space-y-3">
      <PluginCard
        v-for="p in group.plugins"
        :key="p.manifest.id"
        :plugin="p"
        :show-details="showDetails"
        @toggle="(id, enabled) => emit('toggle', id, enabled)"
      />
    </ul>
  </section>
</template>
