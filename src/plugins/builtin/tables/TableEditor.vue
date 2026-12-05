<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext, Table, Workspace } from '@/plugin-api';
import { OvButton, OvDialog, OvIcon, OvIconButton, OvInlineText, OvInput, OvMenu, OvMenuItem, OvPopover, OvSelect } from '@/shared/ui';
import CellEditor from './CellEditor.vue';
import ColumnMenu from './ColumnMenu.vue';
import { run } from './run';
import { COLUMN_TYPES, visibleRows, type ColumnType } from './table';

/** One table: a spreadsheet with typed columns, inline cells, sorting, a text filter, CSV export and rows to tasks. */
const { ctx, table } = defineProps<{ ctx: PluginContext; table: Table }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const filter = shallowRef('');
const sort = shallowRef<{ columnId: string; dir: 'asc' | 'desc' }>();
const rows = computed(() => visibleRows(ws.value, table, filter.value, sort.value));
const grid = computed(() => [...table.columns.map((c) => `${c.width ?? 180}px`), '44px'].join(' '));

const moreOpen = shallowRef(false);
const addOpen = shallowRef(false);
const newName = shallowRef('');
const newType = shallowRef<ColumnType>('text');
const types = computed(() => COLUMN_TYPES.map((x) => ({ value: x, label: t(`tables.types.${x}`) })));

async function addColumn(close: () => void) {
  await run(ctx, 'table.addColumn', {
    id: table.id,
    name: newName.value.trim() || t(`tables.types.${newType.value}`),
    type: newType.value,
  });
  newName.value = '';
  close();
}

const tasksOpen = shallowRef(false);
const taskProject = shallowRef('');
const nameColumn = shallowRef('');
const projects = computed(() => [
  { value: '', label: t('tables.chooseProject') },
  ...Object.values(ws.value.projects)
    .filter((p) => p.kind === 'project' && !p.archived)
    .map((p) => ({ value: p.id, label: p.name })),
]);
const nameColumns = computed(() =>
  table.columns.filter((c) => c.type === 'text' || c.type === 'select' || c.type === 'url').map((c) => ({ value: c.id, label: c.name })),
);
function startTasks() {
  moreOpen.value = false;
  taskProject.value = table.projectId ?? '';
  nameColumn.value = nameColumns.value[0]?.value ?? '';
  tasksOpen.value = true;
}
async function createTasks() {
  const ids = await run<string[]>(ctx, 'table.rowsToTasks', { id: table.id, projectId: taskProject.value, nameColumnId: nameColumn.value });
  tasksOpen.value = false;
  if (ids) {
    ctx.ui.toast({ kind: 'success', text: 'tables.converted', params: { n: ids.length } });
  }
}

async function remove() {
  moreOpen.value = false;
  if ((await ctx.commands.execute('table.delete', { id: table.id })).ok) {
    ctx.ui.toast({ kind: 'info', text: 'tables.deleted' });
    await ctx.ui.navigate('/tables');
  }
}
</script>

<template>
  <section class="flex flex-col gap-4 px-6 py-6" data-testid="table-editor">
    <header class="flex flex-wrap items-center gap-2">
      <OvButton variant="bare" to="/tables" class="text-sm opacity-60 hover:opacity-100">{{ t('tables.nav') }}</OvButton>
      <OvIcon name="next" :size="14" class="opacity-40" />
      <OvIcon :name="table.icon || 'table'" :size="22" class="text-primary" />
      <div class="min-w-0 flex-1">
        <OvInlineText
          :value="table.name"
          size="xl"
          :label="t('tables.name')"
          :placeholder="t('tables.untitled')"
          data-testid="table-name"
          @commit="run(ctx, 'table.update', { id: table.id, name: $event })"
        />
      </div>
      <OvInput v-model="filter" type="search" size="sm" class="w-48" :aria-label="t('tables.filter')" :placeholder="t('tables.filter')" />
      <OvPopover v-model:open="moreOpen" :width="260" align="end" :label="t('tables.more')">
        <template #trigger="{ toggle }">
          <OvIconButton :label="t('tables.more')" @click="toggle"><OvIcon name="more" /></OvIconButton>
        </template>
        <OvMenu>
          <OvMenuItem
            @select="
              moreOpen = false;
              run(ctx, 'table.exportCsv', { id: table.id });
            "
          >
            <OvIcon name="download" />{{ t('tables.exportCsv') }}
          </OvMenuItem>
          <OvMenuItem @select="startTasks"><OvIcon name="check-circle" />{{ t('tables.toTasks') }}</OvMenuItem>
          <OvMenuItem @select="remove"><OvIcon name="delete" />{{ t('tables.delete') }}</OvMenuItem>
        </OvMenu>
      </OvPopover>
    </header>

    <div class="overflow-x-auto rounded-box border border-base-300">
      <div class="min-w-fit text-sm" role="table" :aria-label="table.name || t('tables.untitled')">
        <div class="grid border-b border-base-300 bg-base-200" role="row" :style="{ gridTemplateColumns: grid }">
          <div v-for="c in table.columns" :key="c.id" role="columnheader" class="min-w-0 border-r border-base-300">
            <ColumnMenu
              :ctx="ctx"
              :table-id="table.id"
              :column="c"
              :sorted="sort?.columnId === c.id ? sort.dir : undefined"
              @sort="sort = { columnId: c.id, dir: $event }"
            />
          </div>
          <div class="grid place-items-center">
            <OvPopover v-model:open="addOpen" :width="240" align="end" :label="t('tables.addColumn')">
              <template #trigger="{ toggle }">
                <OvIconButton size="sm" :label="t('tables.addColumn')" data-testid="table-add-column" @click="toggle"
                  ><OvIcon name="add"
                /></OvIconButton>
              </template>
              <template #default="{ close }">
                <div class="flex flex-col gap-2 p-2">
                  <OvInput
                    v-model="newName"
                    size="sm"
                    :aria-label="t('tables.columnName')"
                    :placeholder="t('tables.columnName')"
                    @keydown.enter.prevent="addColumn(close)"
                  />
                  <OvSelect v-model="newType" :options="types" :label="t('tables.columnType')" size="sm" />
                  <OvButton size="sm" variant="primary" @click="addColumn(close)">{{ t('tables.addColumn') }}</OvButton>
                </div>
              </template>
            </OvPopover>
          </div>
        </div>
        <div
          v-for="r in rows"
          :key="r.id"
          role="row"
          class="group grid border-b border-base-200 hover:bg-base-200/40"
          :style="{ gridTemplateColumns: grid }"
        >
          <div v-for="c in table.columns" :key="c.id" role="cell" class="flex min-w-0 items-center border-r border-base-200 py-0.5">
            <CellEditor :ctx="ctx" :table-id="table.id" :row="r" :column="c" />
          </div>
          <div class="grid place-items-center">
            <OvIconButton
              size="xs"
              :label="t('tables.deleteRow')"
              class="opacity-0 group-hover:opacity-100 focus:opacity-100"
              @click="run(ctx, 'table.deleteRow', { id: table.id, rowId: r.id })"
            >
              <OvIcon name="delete" :size="14" />
            </OvIconButton>
          </div>
        </div>
        <p v-if="filter && !rows.length" class="px-3 py-4 opacity-60">{{ t('tables.noMatch') }}</p>
      </div>
    </div>
    <div class="flex items-center gap-3">
      <OvButton size="sm" variant="ghost" data-testid="table-add-row" @click="run(ctx, 'table.addRow', { id: table.id })"
        ><OvIcon name="add" />{{ t('tables.addRow') }}</OvButton
      >
      <span v-if="sort" class="text-sm opacity-60">
        <OvButton variant="bare" class="underline" @click="sort = undefined">{{ t('tables.unsort') }}</OvButton>
      </span>
    </div>

    <OvDialog v-model:open="tasksOpen" :label="t('tables.toTasks')" :close-label="t('tables.cancel')">
      <div class="flex flex-col gap-3 p-5">
        <h2 class="text-lg font-semibold">{{ t('tables.toTasks') }}</h2>
        <p class="text-sm opacity-70">{{ t('tables.toTasksText') }}</p>
        <OvSelect v-model="taskProject" :options="projects" :label="t('tables.chooseProject')" />
        <OvSelect v-model="nameColumn" :options="nameColumns" :label="t('tables.nameColumn')" />
        <div class="flex justify-end gap-2">
          <OvButton variant="ghost" @click="tasksOpen = false">{{ t('tables.cancel') }}</OvButton>
          <OvButton variant="primary" :disabled="!taskProject || !nameColumn" @click="createTasks">{{
            t('tables.createTasks', { n: table.rows.length })
          }}</OvButton>
        </div>
      </div>
    </OvDialog>
  </section>
</template>
