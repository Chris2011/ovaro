<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { OvColorDot } from '@/shared/ui';
import type { Project } from '@/workspace/types';
import { isSynced } from './projectSource';

/**
 * A project's colour; one from another app carries that app's initials in the lower right corner (A for Asana, GH, GL
 * …) – letters, not logos: Ovaro shows no other product's marks.
 */
const { project } = defineProps<{ project: Project }>();
const { t } = useI18n();
const initials = computed(() => {
  const label = project.source?.label ?? '';
  return (label.match(/\p{Lu}/gu) ?? [label.charAt(0).toUpperCase()]).slice(0, 2).join('');
});
const title = computed(() =>
  project.source ? t(isSynced(project) ? 'project.syncedApp' : 'project.fromApp', { app: project.source.label }) : undefined,
);
</script>

<template>
  <span class="relative inline-flex size-5 shrink-0 items-center justify-center">
    <OvColorDot :color="project.color" :size="project.source ? 'md' : 'sm'" />
    <span
      v-if="project.source"
      role="img"
      :aria-label="title"
      :title="title"
      class="absolute -right-1.5 -bottom-1.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full border border-base-300 bg-base-100 px-0.5 text-[8px] leading-none font-bold text-base-content"
      data-testid="project-badge"
      >{{ initials }}</span
    >
  </span>
</template>
