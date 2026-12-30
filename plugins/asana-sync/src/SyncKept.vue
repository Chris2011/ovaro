<script setup lang="ts">
import { shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { OvBadge, OvButton } from '@/shared/ui';
import type { Conflict } from './types';

/** What the user keeps in Ovaro only: both values, and the buttons to sync it after all. What they ignore starts closed. */
type Kept = Conflict & { id: string; project: string };
const { ignored = false } = defineProps<{ list: Kept[]; ignored?: boolean }>();
const emit = defineEmits<{ sync: [conflict: Kept, keep: 'ovaro' | 'asana'] }>();
const { t } = useI18n();
const open = shallowRef(!ignored);

/** The words for a deleted task differ: there is no value to sync. */
const words = (key: string): { text?: string; ovaro: string; asana: string } =>
  key === 'deleted'
    ? { text: 'asana-sync.deletedHere', ovaro: 'asana-sync.deleteThereToo', asana: 'asana-sync.bringBack' }
    : key === 'deletedThere'
      ? { text: 'asana-sync.deletedThere', ovaro: 'asana-sync.makeAnew', asana: 'asana-sync.deleteHereToo' }
      : { ovaro: 'asana-sync.keepOvaro', asana: 'asana-sync.takeAsana' };
</script>

<template>
  <section
    class="mb-6 rounded-box border border-base-300 p-4"
    role="region"
    :aria-label="t(ignored ? 'asana-sync.ignoredTitle' : 'asana-sync.keptTitle')"
    :data-testid="ignored ? 'asana-ignored' : 'asana-kept'"
  >
    <h2 class="flex items-center gap-2 font-semibold">
      {{ t(ignored ? 'asana-sync.ignoredTitle' : 'asana-sync.keptTitle') }}
      <OvBadge>{{ list.length }}</OvBadge>
      <OvButton
        v-if="ignored"
        size="sm"
        variant="ghost"
        class="ml-auto"
        :aria-expanded="open"
        data-testid="asana-ignored-toggle"
        @click="open = !open"
        >{{ t(open ? 'asana-sync.hideIgnored' : 'asana-sync.showConflicts') }}</OvButton
      >
    </h2>
    <p class="mb-2 text-sm opacity-70">{{ t(ignored ? 'asana-sync.ignoredHint' : 'asana-sync.keptHint') }}</p>
    <ul v-if="open" class="divide-y divide-base-300">
      <li v-for="c in list" :key="`${c.id}-${c.key}`" class="flex flex-col gap-2 py-3 text-sm">
        <p class="font-medium break-words">
          <span v-if="c.project" class="font-normal opacity-60">{{ c.project }} › </span>{{ c.name }}
          <span v-if="!words(c.key).text" class="font-normal opacity-60">· {{ c.label ?? t(`asana-sync.keys.${c.key}`) }}</span>
        </p>
        <p v-if="words(c.key).text" class="opacity-80">{{ t(words(c.key).text!) }}</p>
        <dl v-else class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <dt class="opacity-60">{{ t('asana-sync.inOvaro') }}</dt>
          <dd class="min-w-0 break-words whitespace-pre-line">{{ c.localText }}</dd>
          <dt class="opacity-60">{{ t('asana-sync.inAsana') }}</dt>
          <dd class="min-w-0 break-words whitespace-pre-line">{{ c.remoteText }}</dd>
        </dl>
        <div class="flex flex-wrap gap-2">
          <OvButton size="sm" data-testid="asana-kept-ovaro" @click="emit('sync', c, 'ovaro')">{{ t(words(c.key).ovaro) }}</OvButton>
          <OvButton size="sm" data-testid="asana-kept-asana" @click="emit('sync', c, 'asana')">{{ t(words(c.key).asana) }}</OvButton>
        </div>
      </li>
    </ul>
  </section>
</template>
