<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import logo from './logo.svg?raw';

/** Ovaro mark: the round check of the logo (blue → violet). With `wordmark` it shows the name next to it. */
const { wordmark = false } = defineProps<{ wordmark?: boolean }>();
const { t } = useI18n();
</script>

<template>
  <RouterLink to="/home" class="flex items-center gap-2 rounded-field" :aria-label="t('nav.home')">
    <!-- Trusted file from this repository, not user content. -->
    <span class="size-8 shrink-0 [&>svg]:size-full" aria-hidden="true" v-html="logo" />
    <span v-if="wordmark" class="font-display text-xl font-semibold tracking-tight">{{ t('app.name') }}</span>
  </RouterLink>
</template>
