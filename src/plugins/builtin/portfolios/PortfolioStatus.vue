<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Portfolio, PluginContext, StatusColor, Workspace } from '@/plugin-api';
import { OvButton, OvIcon, OvInput, OvMarkdown, OvSelect, OvTextarea } from '@/shared/ui';
import StatusChip from './StatusChip.vue';

/** The Progress tab: status updates of a portfolio, newest first, and the form that posts a new one. */
const { ctx, portfolio } = defineProps<{ ctx: PluginContext; portfolio: Portfolio }>();
const { t, locale } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const updates = computed(() =>
  Object.values(ws.value.statusUpdates)
    .filter((s) => s.target.type === 'portfolio' && s.target.id === portfolio.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
);
const STATUSES: StatusColor[] = ['on_track', 'at_risk', 'off_track', 'on_hold', 'complete'];
const open = shallowRef(false);
const status = shallowRef<StatusColor>('on_track');
const title = shallowRef('');
const text = shallowRef('');
const when = (iso: string) => new Date(iso).toLocaleDateString(locale.value, { day: 'numeric', month: 'short', year: 'numeric' });

function start() {
  status.value = updates.value[0]?.status ?? 'on_track';
  title.value = '';
  text.value = '';
  open.value = true;
}
async function post() {
  if (
    (await ctx.commands.execute('portfolio.setStatus', { id: portfolio.id, status: status.value, title: title.value, text: text.value })).ok
  ) {
    open.value = false;
  }
}
</script>

<template>
  <section class="flex flex-col gap-3 p-6" data-testid="portfolio-status">
    <header class="flex items-center justify-between">
      <h2 class="font-semibold">{{ t('portfolios.statusUpdates') }}</h2>
      <OvButton v-if="!open" size="sm" variant="ghost" data-testid="portfolio-update-status" @click="start"
        ><OvIcon name="megaphone" />{{ t('portfolios.updateStatus') }}</OvButton
      >
    </header>
    <form v-if="open" class="flex flex-col gap-2 rounded-box border border-base-300 p-4" @submit.prevent="post">
      <OvSelect
        v-model="status"
        size="sm"
        :label="t('portfolios.status')"
        :options="STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))"
      />
      <OvInput v-model="title" size="sm" :aria-label="t('portfolios.statusTitle')" :placeholder="t('portfolios.statusTitle')" />
      <OvTextarea v-model="text" :rows="4" :aria-label="t('portfolios.statusText')" :placeholder="t('portfolios.statusTextPlaceholder')" />
      <div class="flex justify-end gap-2">
        <OvButton size="sm" variant="ghost" @click="open = false">{{ t('common.cancel') }}</OvButton>
        <OvButton size="sm" variant="primary" type="submit">{{ t('portfolios.post') }}</OvButton>
      </div>
    </form>
    <p v-if="!updates.length" class="text-sm opacity-60">{{ t('portfolios.noStatusUpdates') }}</p>
    <article v-for="u in updates" :key="u.id" class="rounded-box border border-base-300 p-4">
      <header class="mb-2 flex flex-wrap items-center gap-2">
        <StatusChip :status="u.status" />
        <strong class="flex-1">{{ u.title }}</strong>
        <span class="text-xs opacity-60">{{ ws.users[u.authorId]?.name }} · {{ when(u.createdAt) }}</span>
      </header>
      <OvMarkdown v-if="u.text" :text="u.text" class="text-sm" />
    </article>
  </section>
</template>
