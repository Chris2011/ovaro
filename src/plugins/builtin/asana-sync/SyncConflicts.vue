<script setup lang="ts">
import { shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext } from '@/plugin-api';
import { OvBadge, OvButton, OvIcon } from '@/shared/ui';
import type { Conflict } from './types';

/**
 * Open conflicts of the sync: what changed in Ovaro and in Asana differently since the last sync. Both values side
 * by side with when each changed; the user picks the side that stays. Reloads whenever a sync finishes (`busy`).
 */
const { ctx, busy } = defineProps<{ ctx: PluginContext; busy: boolean }>();
const { t, locale } = useI18n();
const list = shallowRef<(Conflict & { id: string })[]>([]);

async function load() {
  const r = await ctx.commands.execute<(Conflict & { id: string })[]>('asana-sync.conflicts');
  list.value = r.ok ? r.value : [];
}
watch(
  () => busy,
  (now) => !now && void load(),
  { immediate: true },
);

const resolve = (c: Conflict & { id: string }, keep: 'ovaro' | 'asana') =>
  ctx.commands.execute('asana-sync.resolve', { id: c.id, key: c.key, keep }).then(load);
const label = (c: Conflict) => c.label ?? t(`asana-sync.keys.${c.key}`);
const when = (iso: string) =>
  iso ? new Date(iso).toLocaleString(locale.value, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
const newer = (a: string, b: string) => !!a && !!b && a > b;
</script>

<template>
  <section
    v-if="list.length"
    class="mb-6 rounded-box border border-warning/60 bg-warning/5 p-4"
    role="region"
    :aria-label="t('asana-sync.conflictsTitle')"
    data-testid="asana-conflicts"
  >
    <h2 class="flex items-center gap-2 font-semibold">
      <OvIcon name="flag" class="text-warning" />{{ t('asana-sync.conflictsTitle') }}
      <OvBadge tone="error">{{ list.length }}</OvBadge>
    </h2>
    <p class="mb-3 text-sm opacity-70">{{ t('asana-sync.conflictsHint') }}</p>
    <ul class="flex flex-col gap-3">
      <li v-for="c in list" :key="`${c.id}-${c.key}`" class="rounded-box bg-base-100 p-3 text-sm" data-testid="asana-conflict">
        <p class="mb-2 font-medium">
          {{ c.name }} <span class="font-normal opacity-60">· {{ label(c) }}</span>
        </p>
        <template v-if="c.key === 'deleted' || c.key === 'deletedThere'">
          <p class="mb-2 opacity-80">{{ t(c.key === 'deleted' ? 'asana-sync.deletedHere' : 'asana-sync.deletedThere') }}</p>
          <div class="flex flex-wrap gap-2">
            <OvButton size="sm" @click="resolve(c, 'ovaro')">{{
              t(c.key === 'deleted' ? 'asana-sync.deleteThereToo' : 'asana-sync.makeAnew')
            }}</OvButton>
            <OvButton size="sm" @click="resolve(c, 'asana')">{{
              t(c.key === 'deleted' ? 'asana-sync.bringBack' : 'asana-sync.deleteHereToo')
            }}</OvButton>
          </div>
        </template>
        <div v-else class="grid gap-2 sm:grid-cols-2">
          <div class="flex flex-col gap-1 rounded-box border border-base-300 p-2">
            <span class="flex items-center gap-1 text-xs opacity-60">
              {{ t('asana-sync.inOvaro') }}
              <template v-if="c.localAt">· {{ t('asana-sync.changedAt', { when: when(c.localAt) }) }}</template>
              <OvBadge v-if="newer(c.localAt, c.remoteAt)" tone="primary">{{ t('asana-sync.newer') }}</OvBadge>
            </span>
            <span class="break-words whitespace-pre-line">{{ c.localText }}</span>
            <OvButton size="sm" class="mt-auto self-start" data-testid="asana-keep-ovaro" @click="resolve(c, 'ovaro')">{{
              t('asana-sync.keepOvaro')
            }}</OvButton>
          </div>
          <div class="flex flex-col gap-1 rounded-box border border-base-300 p-2">
            <span class="flex items-center gap-1 text-xs opacity-60">
              {{ t('asana-sync.inAsana') }}
              <template v-if="c.remoteAt">· {{ t('asana-sync.changedAt', { when: when(c.remoteAt) }) }}</template>
              <OvBadge v-if="newer(c.remoteAt, c.localAt)" tone="primary">{{ t('asana-sync.newer') }}</OvBadge>
            </span>
            <span class="break-words whitespace-pre-line">{{ c.remoteText }}</span>
            <OvButton size="sm" class="mt-auto self-start" data-testid="asana-take-asana" @click="resolve(c, 'asana')">{{
              t('asana-sync.takeAsana')
            }}</OvButton>
          </div>
        </div>
      </li>
    </ul>
  </section>
</template>
