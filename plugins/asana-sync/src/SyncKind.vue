<script setup lang="ts">
import { useI18n } from 'vue-i18n';

/** What happened to a thing, marked as in git: + added, − deleted, ~ changed. */
const { kind } = defineProps<{ kind: 'added' | 'deleted' | 'changed' }>();
const { t } = useI18n();
const LOOK = {
  added: { mark: '+', color: 'text-success' },
  deleted: { mark: '−', color: 'text-error' },
  changed: { mark: '~', color: 'text-warning' },
} as const;
</script>

<template>
  <span class="inline-flex shrink-0 items-center gap-1 text-xs font-medium" :class="LOOK[kind].color" :data-kind="kind">
    <span class="w-3 text-center font-mono text-sm leading-none" aria-hidden="true">{{ LOOK[kind].mark }}</span
    >{{ t(`asana-sync.kind.${kind}`) }}
  </span>
</template>
