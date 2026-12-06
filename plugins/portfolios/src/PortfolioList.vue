<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { dates, type FieldValue, type Portfolio, type PluginContext, type Workspace } from '@/plugin-api';
import { OvAvatar, OvButton, OvColorDot, OvIcon, OvIconButton, OvProgress, OvSelect } from '@/shared/ui';
import FieldCell from './FieldCell.vue';
import { rowsOf } from './rows';
import StatusChip from './StatusChip.vue';

/** The List tab: one row per project or nested portfolio, with fields, reordering and adding / removing. */
const { ctx, portfolio } = defineProps<{ ctx: PluginContext; portfolio: Portfolio }>();
const { t, locale } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const rows = computed(() => rowsOf(ws.value, portfolio));
const fields = computed(() => portfolio.customFieldIds.map((id) => ws.value.customFields[id]).filter((f) => !!f));
const run = (id: string, params: Record<string, unknown>) => ctx.commands.execute(id, { id: portfolio.id, ...params });
const day = (iso?: string) => (iso ? dates.fromIsoDate(iso).toLocaleDateString(locale.value, { day: 'numeric', month: 'short' }) : '–');

const addOptions = computed(() => [
  { value: '', label: t('portfolios.addWork') },
  ...Object.values(ws.value.projects)
    .filter((p) => p.kind === 'project' && !p.archived && !portfolio.items.includes(`project:${p.id}`))
    .map((p) => ({ value: `project:${p.id}`, label: p.name })),
  ...Object.values(ws.value.portfolios)
    .filter((p) => p.id !== portfolio.id && !portfolio.items.includes(`portfolio:${p.id}`))
    .map((p) => ({ value: `portfolio:${p.id}`, label: `${t('portfolios.portfolio')}: ${p.name}` })),
]);
const fieldOptions = computed(() => [
  { value: '', label: t('portfolios.addField') },
  ...Object.values(ws.value.customFields)
    .filter((f) => !portfolio.customFieldIds.includes(f.id) && f.type !== 'formula')
    .map((f) => ({ value: f.id, label: f.name })),
]);
const setFields = (ids: string[]) => run('portfolio.update', { customFieldIds: ids });
const valueOf = (item: string, fieldId: string) => portfolio.values?.[item]?.[fieldId];
const setValue = (item: string, fieldId: string, value: FieldValue) =>
  ctx.commands.execute('portfolio.setFieldValue', { id: portfolio.id, item, fieldId, value });
</script>

<template>
  <section class="flex flex-col gap-3 p-6">
    <div class="flex flex-wrap items-center gap-2">
      <OvSelect
        model-value=""
        size="sm"
        :label="t('portfolios.addWork')"
        :options="addOptions"
        data-testid="portfolio-add"
        @update:model-value="(v) => v && run('portfolio.addItem', { item: v })"
      />
      <OvSelect
        model-value=""
        size="sm"
        :label="t('portfolios.addField')"
        :options="fieldOptions"
        @update:model-value="(v) => v && setFields([...portfolio.customFieldIds, v])"
      />
    </div>
    <div class="overflow-x-auto rounded-box border border-base-300">
      <table class="w-full text-sm">
        <thead class="bg-base-200/60 text-left text-xs opacity-80">
          <tr>
            <th class="px-3 py-2 font-medium">{{ t('portfolios.cols.name') }}</th>
            <th class="px-3 py-2 font-medium">{{ t('portfolios.cols.status') }}</th>
            <th class="px-3 py-2 font-medium">{{ t('portfolios.cols.progress') }}</th>
            <th class="px-3 py-2 font-medium">{{ t('portfolios.cols.owner') }}</th>
            <th class="px-3 py-2 font-medium">{{ t('portfolios.cols.dates') }}</th>
            <th class="px-3 py-2 font-medium">{{ t('portfolios.cols.tasks') }}</th>
            <th v-for="f in fields" :key="f.id" class="px-3 py-2 font-medium whitespace-nowrap">
              {{ f.name }}
              <OvIconButton
                size="xs"
                :label="t('portfolios.removeField', { name: f.name })"
                @click="setFields(portfolio.customFieldIds.filter((id) => id !== f.id))"
                ><OvIcon name="close"
              /></OvIconButton>
            </th>
            <th class="px-3 py-2">
              <span class="sr-only">{{ t('portfolios.cols.actions') }}</span>
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-base-300">
          <tr v-if="!rows.length">
            <td :colspan="7 + fields.length" class="px-3 py-6 text-center opacity-60">{{ t('portfolios.noItems') }}</td>
          </tr>
          <tr v-for="(r, i) in rows" :key="r.item" data-testid="portfolio-row">
            <td class="px-3 py-2">
              <OvButton variant="bare" :to="r.to" class="flex items-center gap-2 font-medium hover:underline">
                <OvIcon :name="r.kind === 'project' ? 'project' : 'portfolio'" class="opacity-60" /><OvColorDot :color="r.color" />{{
                  r.name
                }}
              </OvButton>
            </td>
            <td class="px-3 py-2"><StatusChip :status="r.status?.status" /></td>
            <td class="px-3 py-2">
              <span class="flex w-32 items-center gap-2">
                <OvProgress :value="r.percent" :max="100" :label="t('portfolios.progressOf', { name: r.name })" />
                <span class="text-xs whitespace-nowrap tabular-nums">{{ r.percent }} %</span>
              </span>
            </td>
            <td class="px-3 py-2">
              <OvAvatar :name="ws.users[r.ownerId]?.name" :color="ws.users[r.ownerId]?.color" :title="ws.users[r.ownerId]?.name" />
            </td>
            <td class="px-3 py-2 whitespace-nowrap">{{ day(r.startOn) }} – {{ day(r.dueOn) }}</td>
            <td class="px-3 py-2 whitespace-nowrap">{{ t('portfolios.taskCounts', { open: r.open, done: r.done }) }}</td>
            <td v-for="f in fields" :key="f.id" class="px-3 py-1.5">
              <FieldCell
                :field="f"
                :value="valueOf(r.item, f.id)"
                :label="`${f.name}: ${r.name}`"
                @change="(v) => setValue(r.item, f.id, v)"
              />
            </td>
            <td class="px-2 py-1.5 whitespace-nowrap">
              <OvIconButton
                size="xs"
                :disabled="i === 0"
                :label="t('portfolios.moveUp')"
                @click="run('portfolio.addItem', { item: r.item, index: portfolio.items.indexOf(r.item) - 1 })"
                ><OvIcon name="arrow-up"
              /></OvIconButton>
              <OvIconButton
                size="xs"
                :disabled="i === rows.length - 1"
                :label="t('portfolios.moveDown')"
                @click="run('portfolio.addItem', { item: r.item, index: portfolio.items.indexOf(r.item) + 1 })"
                ><OvIcon name="arrow-down"
              /></OvIconButton>
              <OvIconButton
                size="xs"
                :label="t('portfolios.remove', { name: r.name })"
                @click="run('portfolio.removeItem', { item: r.item })"
                ><OvIcon name="close"
              /></OvIconButton>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
