<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { OvIcon } from '@/shared/ui';
import SyncKind from './SyncKind.vue';
import type { Change } from './types';

/** What a sync did, value by value: brought in from Asana or sent there, old → new. */
const { changes } = defineProps<{ changes: Change[] }>();
const { t } = useI18n();
const MAX = 60;
const shown = computed(() => changes.slice(0, MAX));
const label = (c: Change) => c.label ?? t(`asana-sync.keys.${c.key}`);
const kindOf = (c: Change) => (c.key === 'created' ? 'added' : c.key === 'deleted' ? 'deleted' : 'changed');
</script>

<template>
  <details v-if="changes.length" class="rounded-box border border-base-300 p-3 text-sm" data-testid="asana-changes">
    <summary class="cursor-pointer font-medium">{{ t('asana-sync.changesTitle') }} ({{ changes.length }})</summary>
    <ul class="mt-2 flex flex-col gap-1">
      <li v-for="(c, i) in shown" :key="i" class="flex flex-wrap items-baseline gap-x-2">
        <span class="flex shrink-0 items-center gap-1 text-xs opacity-60">
          <OvIcon :name="c.dir === 'in' ? 'download' : 'upload'" :size="12" />{{
            c.dir === 'in' ? t('asana-sync.changesIn') : t('asana-sync.changesOut')
          }}
        </span>
        <SyncKind :kind="kindOf(c)" />
        <span v-if="c.project" class="opacity-60">{{ c.project }} ›</span>
        <span class="font-medium">{{ c.name }}</span>
        <span v-if="kindOf(c) === 'changed'" class="opacity-60">{{ label(c) }}</span>
        <span v-if="c.key !== 'created' && c.key !== 'deleted'" class="min-w-0 break-words">
          <s class="opacity-50">{{ c.from }}</s> → {{ c.to }}
        </span>
      </li>
    </ul>
    <p v-if="changes.length > MAX" class="mt-1 text-xs opacity-60">{{ t('asana-sync.changesMore', { n: changes.length - MAX }) }}</p>
  </details>
</template>
