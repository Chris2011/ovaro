<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { OvButton } from '@/shared/ui';
import type { Source } from '../history';

/** What an answer was given from Ovaro's help: each source with its kind; FAQ answers and glossary terms open. */
const { sources } = defineProps<{ sources: Source[] }>();
const { t } = useI18n();
const PAGES: Partial<Record<Source['kind'], (id: string) => string>> = { faq: (id) => `/faq#${id}`, glossary: () => '/glossary' };
</script>

<template>
  <footer class="mt-2 border-t border-base-300 pt-1 text-xs" data-testid="ai-sources">
    <span class="opacity-70">{{ t('ai-assistant.chat.sources') }}</span>
    <ul class="flex flex-wrap gap-x-3 gap-y-1">
      <li v-for="source in sources" :key="`${source.kind}:${source.id}`">
        <span class="me-1 opacity-70">{{ t(`help.kinds.${source.kind}`) }}:</span>
        <OvButton v-if="PAGES[source.kind]" variant="bare" class="underline" :to="PAGES[source.kind]!(source.id)">{{
          source.title
        }}</OvButton>
        <span v-else>{{ source.title }}</span>
      </li>
    </ul>
  </footer>
</template>
