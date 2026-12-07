<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { OvIcon } from '@/shared/ui';
import { syncState } from './serverSync';

/** Shows when the open workspace is not in step with the server: saving, or offline with changes waiting. */
const { t } = useI18n();
</script>

<template>
  <span
    v-if="syncState !== 'online'"
    class="flex items-center gap-1 text-xs"
    :class="syncState === 'offline' ? 'text-warning' : 'text-base-content/60'"
    role="status"
    :title="syncState === 'offline' ? t('sync.offline') : undefined"
    data-testid="sync-state"
  >
    <OvIcon :name="syncState === 'offline' ? 'bell' : 'repeat'" />
    <span class="hidden sm:inline">{{ syncState === 'offline' ? t('sync.offlineShort') : t('sync.saving') }}</span>
  </span>
</template>
