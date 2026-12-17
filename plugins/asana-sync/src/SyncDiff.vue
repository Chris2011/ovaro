<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { DiffLine } from './merge';

/**
 * Only what changed since the last sync, in plain words: new, removed or moved (with its places); what stayed the same
 * is left out. `counted`: a list – then also how many entries it had and has, when that changed.
 */
const { lines, counted = false } = defineProps<{ lines: DiffLine[]; counted?: boolean }>();
const { t } = useI18n();
const changed = computed(() => lines.filter((l) => l.mark !== 'same'));
const before = computed(() => lines.filter((l) => l.mark !== 'added').length);
const now = computed(() => lines.filter((l) => l.mark !== 'removed').length);
const LOOK = {
  added: 'bg-success/10 text-success',
  removed: 'bg-error/10 text-error',
  moved: 'bg-warning/10 text-warning',
  same: '',
} as const;
</script>

<template>
  <div class="flex flex-col gap-1 text-sm" data-testid="asana-diff">
    <p v-if="!changed.length" class="opacity-60">{{ t('asana-sync.diff.none') }}</p>
    <ul v-else class="flex flex-col gap-1">
      <li v-for="(line, i) in changed" :key="i" class="flex items-baseline gap-2" :data-mark="line.mark">
        <span class="shrink-0 rounded px-1.5 text-xs font-medium" :class="LOOK[line.mark]">{{ t(`asana-sync.diff.${line.mark}`) }}</span>
        <span class="min-w-0 flex-1 break-words whitespace-pre-wrap" :class="line.mark === 'removed' && 'line-through opacity-70'">{{
          line.text || ' '
        }}</span>
        <span v-if="line.mark === 'moved'" class="shrink-0 text-xs opacity-60">{{
          t('asana-sync.diff.places', { from: line.from, to: line.to })
        }}</span>
        <span v-else-if="line.mark === 'added' && line.to" class="shrink-0 text-xs opacity-60">{{
          t('asana-sync.diff.at', { to: line.to })
        }}</span>
      </li>
    </ul>
    <p v-if="counted && before !== now" class="text-xs opacity-70" data-testid="asana-diff-count">
      {{ t('asana-sync.diff.count', { before, now }) }}
    </p>
  </div>
</template>
