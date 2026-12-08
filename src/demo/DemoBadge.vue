<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { OvButton, OvIcon } from '@/shared/ui';
import { DOWNLOAD_URL, PORTAL_URL } from './links';

/** In the corner of the demo: what this is, and where to get the real Ovaro and its plugins. */
const { t } = useI18n();
// locally (`npm run dev`) there is no portal beside the app: the plugins it can install are in Plugins › Available
const LOCAL = import.meta.env.DEV;
</script>

<template>
  <div class="flex max-w-xs flex-col gap-2 rounded-box border border-base-300 bg-base-100 p-3 text-sm shadow-lg" data-testid="demo-badge">
    <p class="flex items-center gap-1.5 font-semibold"><OvIcon name="eye" />{{ t('demo.title') }}</p>
    <p class="hidden opacity-75 sm:block">{{ t('demo.text') }}</p>
    <div class="flex flex-wrap gap-2">
      <OvButton size="xs" variant="primary" :href="DOWNLOAD_URL">{{ t('demo.get') }}</OvButton>
      <OvButton size="xs" :to="LOCAL ? '/plugins?tab=available' : undefined" :href="LOCAL ? undefined : PORTAL_URL">{{
        t('demo.plugins')
      }}</OvButton>
    </div>
  </div>
</template>
