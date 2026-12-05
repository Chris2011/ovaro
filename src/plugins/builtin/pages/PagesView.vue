<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import type { Page, PluginContext, Workspace } from '@/plugin-api';
import { OvButton, OvEmpty, OvIcon, OvIconButton, OvInput } from '@/shared/ui';
import PageEditor from './PageEditor.vue';
import { run } from './run';

/** The wiki: the page tree (search, add, collapse, drag to re-parent) on the left, the open page on the right. */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
const route = useRoute();
const ws = computed(() => ctx.workspace.get() as Workspace);
const page = computed(() => ws.value.pages[String(route.params.id ?? '')]);
const search = shallowRef('');
const collapsed = shallowRef(new Set<string>());
const dragged = shallowRef<string>();

// Children per parent ('' = top level); pages whose parent is gone show at the top level.
const children = computed(() => {
  const map = new Map<string, Page[]>();
  const all = Object.values(ws.value.pages).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const p of all) {
    const key = p.parentId && ws.value.pages[p.parentId] ? p.parentId : '';
    map.set(key, [...(map.get(key) ?? []), p]);
  }
  return map;
});
const rows = computed(() => {
  const out: { page: Page; depth: number; parent: boolean }[] = [];
  const walk = (parentId: string, depth: number) => {
    for (const p of children.value.get(parentId) ?? []) {
      out.push({ page: p, depth, parent: children.value.has(p.id) });
      if (!collapsed.value.has(p.id)) {
        walk(p.id, depth + 1);
      }
    }
  };
  walk('', 0);
  return out;
});
const results = computed(() => {
  const q = search.value.trim().toLowerCase();
  return q ? Object.values(ws.value.pages).filter((p) => p.title.toLowerCase().includes(q) || p.content.toLowerCase().includes(q)) : [];
});

function toggle(id: string) {
  const next = new Set(collapsed.value);
  if (!next.delete(id)) {
    next.add(id);
  }
  collapsed.value = next;
}

async function add(parentId?: string) {
  const id = await run<string>(ctx, 'page.create', parentId ? { parentId } : {});
  if (id) {
    if (parentId) {
      collapsed.value = new Set([...collapsed.value].filter((x) => x !== parentId));
    }
    await ctx.ui.navigate(`/pages/${id}`);
  }
}

function drop(parentId?: string) {
  const id = dragged.value;
  dragged.value = undefined;
  if (id && id !== parentId) {
    void run(ctx, 'page.move', parentId ? { id, parentId } : { id });
  }
}
</script>

<template>
  <div class="flex h-full min-h-0 flex-col md:flex-row" data-testid="pages">
    <aside class="flex w-full shrink-0 flex-col gap-2 border-base-300 p-3 md:w-72 md:border-r" @dragover.prevent @drop.self="drop()">
      <div class="flex items-center gap-2">
        <h1 class="flex-1 font-display text-xl font-semibold">{{ t('pages.nav') }}</h1>
        <OvIconButton :label="t('pages.new')" size="sm" data-testid="pages-new" @click="add()"><OvIcon name="add" /></OvIconButton>
      </div>
      <OvInput v-model="search" type="search" size="sm" :aria-label="t('pages.search')" :placeholder="t('pages.search')" />
      <nav v-if="search.trim()" class="flex flex-col">
        <OvButton
          v-for="p in results"
          :key="p.id"
          variant="bare"
          :to="`/pages/${p.id}`"
          class="flex items-center gap-2 truncate rounded-md px-2 py-1 text-sm hover:bg-base-200"
        >
          <OvIcon :name="p.icon || 'files'" :size="14" />{{ p.title || t('pages.untitled') }}
        </OvButton>
        <p v-if="!results.length" class="px-2 py-4 text-sm opacity-60">{{ t('pages.noResults') }}</p>
      </nav>
      <nav v-else class="flex flex-col" :aria-label="t('pages.tree')">
        <div
          v-for="row in rows"
          :key="row.page.id"
          draggable="true"
          class="group flex items-center gap-0.5 rounded-md pr-1 text-sm hover:bg-base-200"
          :class="{ 'bg-base-200 font-medium': row.page.id === page?.id }"
          :style="{ paddingLeft: `${row.depth * 14}px` }"
          @dragstart="dragged = row.page.id"
          @dragover.prevent
          @drop.stop="drop(row.page.id)"
        >
          <OvIconButton
            v-if="row.parent"
            size="xs"
            :label="collapsed.has(row.page.id) ? t('pages.expand') : t('pages.collapse')"
            @click="toggle(row.page.id)"
          >
            <OvIcon :name="collapsed.has(row.page.id) ? 'next' : 'down'" :size="14" />
          </OvIconButton>
          <span v-else class="inline-block w-6" />
          <OvButton variant="bare" :to="`/pages/${row.page.id}`" class="flex min-w-0 flex-1 items-center gap-2 py-1">
            <OvIcon :name="row.page.icon || 'files'" :size="14" class="shrink-0 opacity-70" /><span class="truncate">{{
              row.page.title || t('pages.untitled')
            }}</span>
          </OvButton>
          <OvIconButton
            size="xs"
            :label="t('pages.addChild')"
            class="opacity-0 group-hover:opacity-100 focus:opacity-100"
            @click="add(row.page.id)"
            ><OvIcon name="add" :size="14"
          /></OvIconButton>
        </div>
        <p v-if="!rows.length" class="px-2 py-4 text-sm opacity-60">{{ t('pages.none') }}</p>
      </nav>
    </aside>
    <section class="min-w-0 flex-1 overflow-y-auto">
      <PageEditor v-if="page" :key="page.id" :ctx="ctx" :page="page" />
      <OvEmpty v-else icon="files" :title="t('pages.emptyTitle')" :text="t('pages.emptyText')">
        <OvButton variant="primary" class="mt-2" @click="add()"><OvIcon name="add" />{{ t('pages.new') }}</OvButton>
      </OvEmpty>
    </section>
  </div>
</template>
