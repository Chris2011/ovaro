<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext, Workspace } from '@/plugin-api';
import { OvAvatar, OvButton, OvColorDot, OvEmpty, OvIcon, OvPageHeader, OvProgress } from '@/shared/ui';
import { itemRow } from './rows';
import StatusChip from './StatusChip.vue';

/** All portfolios with their status, progress and owner. */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const rows = computed(() =>
  Object.values(ws.value.portfolios)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((p) => ({ p, row: itemRow(ws.value, `portfolio:${p.id}`)!, owner: ws.value.users[p.ownerId] })),
);
</script>

<template>
  <section class="mx-auto max-w-5xl px-6 py-8">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <OvPageHeader :title="t('portfolios.name')" :subtitle="t('portfolios.subtitle')" />
      <OvButton variant="primary" size="sm" data-testid="portfolios-create" @click="ctx.commands.execute('portfolios.new')"
        ><OvIcon name="add" />{{ t('portfolios.create') }}</OvButton
      >
    </div>
    <OvEmpty v-if="!rows.length" icon="portfolio" :title="t('portfolios.empty')" :text="t('portfolios.emptyText')" />
    <ul v-else class="divide-y divide-base-300 rounded-box border border-base-300" data-testid="portfolios-list">
      <li v-for="{ p, row, owner } in rows" :key="p.id" class="flex items-center gap-3 px-4 py-3">
        <OvColorDot :color="p.color" size="md" />
        <OvButton variant="bare" :to="`/portfolios/${p.id}`" class="min-w-0 flex-1 text-left">
          <span class="block truncate font-medium hover:underline">{{ p.name }}</span>
          <span class="text-xs opacity-60">{{ t('portfolios.nItems', { n: p.items.length }) }}</span>
        </OvButton>
        <StatusChip :status="row.status?.status" />
        <span class="hidden w-32 items-center gap-2 sm:flex">
          <OvProgress :value="row.percent" :max="100" :label="t('portfolios.progressOf', { name: p.name })" />
          <span class="text-xs whitespace-nowrap tabular-nums">{{ row.percent }} %</span>
        </span>
        <OvAvatar :name="owner?.name" :color="owner?.color" :title="owner?.name" />
      </li>
    </ul>
  </section>
</template>
