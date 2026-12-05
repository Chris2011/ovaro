<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { dates, type Notification, type PluginContext, type Workspace } from '@/plugin-api';
import { OvButton, OvEmpty, OvPageHeader, OvSegmentedControl, OvShortcut, OvTabs } from '@/shared/ui';
import InboxReader from './InboxReader.vue';
import InboxRow from './InboxRow.vue';

/** The inbox page: tabs, filter, notifications grouped by day (J/K/I/U on the list) and the reading pane. */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t, locale } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);

type Tab = 'activity' | 'bookmarks' | 'archive';
type Filter = 'all' | 'unread' | 'mentions' | 'assigned';
const TABS: Record<Tab, (n: Notification) => boolean> = {
  activity: (n) => !n.archived,
  bookmarks: (n) => !!n.bookmarked,
  archive: (n) => n.archived,
};
const FILTERS: Record<Filter, (n: Notification) => boolean> = {
  all: () => true,
  unread: (n) => !n.read,
  mentions: (n) => n.kind === 'mention',
  assigned: (n) => n.kind === 'assigned',
};
const tab = shallowRef<Tab>('activity');
const filter = shallowRef<Filter>('all');
const selectedId = shallowRef<string>();
const list = useTemplateRef<HTMLElement>('list');

const mine = computed(() => Object.values(ws.value.notifications).filter((n) => n.userId === ws.value.meId));
const items = computed(() =>
  mine.value.filter((n) => TABS[tab.value](n) && FILTERS[filter.value](n)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
);
const groups = computed(() => {
  const out: { day: string; label: string; items: Notification[] }[] = [];
  for (const n of items.value) {
    const day = dates.today(new Date(n.createdAt));
    if (out.at(-1)?.day !== day) {
      const rel = dates.relativeDay(day, locale.value);
      out.push({ day, label: rel.key ? t(`dates.${rel.key}`) : rel.text, items: [] });
    }
    out.at(-1)!.items.push(n);
  }
  return out;
});
// From all of mine: reading an unread one under the "Unread" filter keeps it open.
const selected = computed(() => mine.value.find((n) => n.id === selectedId.value));
const tabs = computed(() =>
  (['activity', 'bookmarks', 'archive'] as const).map((value) => ({
    value,
    label: t(`inbox.tabs.${value}`),
    count: value === 'activity' ? mine.value.filter((n) => !n.read && !n.archived).length : undefined,
  })),
);
const filters = computed(() =>
  (['all', 'unread', 'mentions', 'assigned'] as const).map((value) => ({ value, label: t(`inbox.filters.${value}`) })),
);

const update = (ids: string[], change: { read?: boolean; archived?: boolean; bookmarked?: boolean }) =>
  ids.length ? ctx.commands.execute('inbox.update', { ids, ...change }) : undefined;

function select(n: Notification) {
  selectedId.value = n.id;
  if (!n.read) {
    void update([n.id], { read: true });
  }
}

async function focusSelected() {
  await nextTick();
  list.value?.querySelector<HTMLElement>(`[data-nid="${selectedId.value}"]`)?.focus();
}

function move(step: number) {
  const all = items.value;
  const i = all.findIndex((n) => n.id === selectedId.value);
  const next = all[i < 0 ? 0 : Math.min(all.length - 1, Math.max(0, i + step))];
  if (next) {
    select(next);
    void focusSelected();
  }
}

function archive(n: Notification) {
  const all = items.value;
  const i = all.indexOf(n);
  if (n.id === selectedId.value && tab.value !== 'bookmarks') {
    selectedId.value = (all[i + 1] ?? all[i - 1])?.id;
    void focusSelected();
  }
  void update([n.id], { archived: !n.archived });
}

function onKey(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('textarea, input')) {
    return;
  }
  const n = selected.value;
  const actions: Record<string, () => void> = {
    j: () => move(1),
    k: () => move(-1),
    i: () => n && archive(n),
    u: () => n && void update([n.id], { read: !n.read }),
  };
  const action = actions[e.key.toLowerCase()];
  if (action) {
    e.preventDefault();
    action();
  }
}

const markAllRead = () =>
  update(
    items.value.filter((n) => !n.read).map((n) => n.id),
    { read: true },
  );
const archiveAll = () =>
  update(
    items.value.map((n) => n.id),
    { archived: true },
  );
</script>

<template>
  <section class="mx-auto flex h-full min-h-0 max-w-7xl flex-col px-6 py-6">
    <div class="flex flex-wrap items-start gap-3">
      <OvPageHeader :title="t('inbox.name')" />
      <div class="ml-auto flex gap-2">
        <OvButton size="sm" variant="ghost" :disabled="!items.some((n) => !n.read)" data-testid="inbox-mark-all-read" @click="markAllRead">
          {{ t('inbox.markAllRead') }}
        </OvButton>
        <OvButton
          v-if="tab === 'activity'"
          size="sm"
          variant="ghost"
          :disabled="!items.length"
          data-testid="inbox-archive-all"
          @click="archiveAll"
        >
          {{ t('inbox.archiveAll') }}
        </OvButton>
      </div>
    </div>
    <OvTabs v-model="tab" :items="tabs" :label="t('inbox.name')" />
    <div class="py-3">
      <OvSegmentedControl v-model="filter" :options="filters" :label="t('inbox.filterLabel')" test-id-prefix="inbox-filter" />
    </div>
    <div class="grid min-h-0 flex-1 gap-4 lg:grid-cols-2">
      <div ref="list" class="min-h-0 overflow-auto" data-testid="inbox-list" @keydown="onKey">
        <OvEmpty v-if="!items.length" icon="inbox" :title="t(`inbox.empty.${tab}`)" :text="t('inbox.empty.text')" />
        <section v-for="g in groups" :key="g.day" :aria-label="g.label">
          <h2 class="px-2 pt-3 pb-1 text-xs font-semibold tracking-wide uppercase opacity-60">{{ g.label }}</h2>
          <ul class="flex flex-col">
            <InboxRow
              v-for="n in g.items"
              :key="n.id"
              :ctx="ctx"
              :notification="n"
              :selected="n.id === selectedId"
              @select="select(n)"
              @toggle-read="update([n.id], { read: !n.read })"
              @bookmark="update([n.id], { bookmarked: !n.bookmarked })"
              @archive="archive(n)"
            />
          </ul>
        </section>
        <p v-if="items.length" class="flex flex-wrap items-center gap-1.5 px-2 py-4 text-xs opacity-60">
          <OvShortcut>J</OvShortcut><OvShortcut>K</OvShortcut>{{ t('inbox.keys.move') }} · <OvShortcut>I</OvShortcut
          >{{ t('inbox.keys.archive') }} · <OvShortcut>U</OvShortcut>{{ t('inbox.keys.unread') }}
        </p>
      </div>
      <InboxReader v-if="selected" :key="selected.id" :ctx="ctx" :notification="selected" />
      <OvEmpty v-else class="hidden lg:flex" icon="mail" :title="t('inbox.nothingSelected')" />
    </div>
  </section>
</template>
