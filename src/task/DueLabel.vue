<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { relativeDay, today } from '@/shared/dates';

/** A due date as people say it ("Today", "Tomorrow", "Friday", "3 Dec"), red when overdue, green today. */
const { due, start, completed = false } = defineProps<{ due?: string; start?: string; completed?: boolean }>();
const { t, locale } = useI18n();

const text = (iso: string) => {
  const r = relativeDay(iso, locale.value);
  return r.key ? t(`dates.${r.key}`) : r.text;
};
const label = computed(() => (due ? (start ? `${text(start)} – ${text(due)}` : text(due)) : ''));
const tone = computed(() => {
  if (!due || completed) {
    return 'text-base-content/60';
  }
  const now = today();
  return due < now ? 'text-error' : due === now ? 'text-success' : 'text-base-content/70';
});
</script>

<template>
  <span v-if="due" class="text-xs whitespace-nowrap" :class="tone" data-testid="due-label">{{ label }}</span>
</template>
