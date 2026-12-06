<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import type { PluginContext, Workspace } from '@/plugin-api';
import { OvButton, OvEmpty, OvIcon, OvPageHeader } from '@/shared/ui';
import TableEditor from './TableEditor.vue';

/** `/tables`: every table as a tile; `/tables/:id`: one table. */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
const route = useRoute();
const ws = computed(() => ctx.workspace.get() as Workspace);
const table = computed(() => ws.value.tables[String(route.params.id ?? '')]);
const tables = computed(() => Object.values(ws.value.tables).sort((a, b) => (a.name || '').localeCompare(b.name || '')));
</script>

<template>
  <TableEditor v-if="table" :key="table.id" :ctx="ctx" :table="table" />
  <section v-else class="mx-auto max-w-6xl px-6 py-8" data-testid="tables">
    <OvPageHeader :title="t('tables.nav')" :subtitle="t('tables.subtitle')" />
    <div class="mb-4">
      <OvButton variant="primary" data-testid="tables-new" @click="ctx.commands.execute('table.new')"
        ><OvIcon name="add" />{{ t('tables.new') }}</OvButton
      >
    </div>
    <OvEmpty v-if="!tables.length" icon="table" :title="t('tables.emptyTitle')" :text="t('tables.emptyText')" />
    <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <OvButton
        v-for="x in tables"
        :key="x.id"
        variant="bare"
        :to="`/tables/${x.id}`"
        class="flex items-center gap-3 rounded-box border border-base-300 p-4 text-left hover:bg-base-200"
      >
        <OvIcon :name="x.icon || 'table'" :size="22" class="text-primary" />
        <span class="min-w-0">
          <span class="block truncate font-medium">{{ x.name || t('tables.untitled') }}</span>
          <span class="text-sm opacity-60">{{ t('tables.counts', { rows: x.rows.length, columns: x.columns.length }) }}</span>
        </span>
      </OvButton>
    </div>
  </section>
</template>
