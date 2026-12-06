<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core';
import { computed, nextTick, onBeforeUnmount, shallowRef, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { ActivityFeed, MentionTextarea, type Page, type PluginContext, type Workspace } from '@/plugin-api';
import {
  OvButton,
  OvDialog,
  OvIcon,
  OvIconButton,
  OvInlineText,
  OvInput,
  OvMarkdown,
  OvMenu,
  OvMenuItem,
  OvPopover,
  OvSegmentedControl,
  OvSelect,
} from '@/shared/ui';
import { insertAt, openChecklistItems, prefixLines, slashAt, wrap, type Edit } from './markdown';
import { run } from './run';

/**
 * One page: icon, title, project link, favourite and actions; a Markdown editor (toolbar, "/" menu, @mentions) with
 * a live preview next to it or instead of it; comments below. Text is saved shortly after typing stops.
 */
const { ctx, page } = defineProps<{ ctx: PluginContext; page: Page }>();
const { t, locale } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const box = useTemplateRef<HTMLElement>('box');
const area = () => box.value?.querySelector('textarea');

const draft = shallowRef(page.content);
let unsaved = false;
const saveNow = async (id: string, content: string) => {
  await run(ctx, 'page.update', { id, content });
  unsaved = false;
};
const save = useDebounceFn(saveNow, 700);
function changed() {
  unsaved = true;
  void save(page.id, draft.value);
}
onBeforeUnmount(() => {
  if (unsaved) {
    void saveNow(page.id, draft.value);
  }
});
// Undo, redo or another window changed the text: show it, unless typing is still being saved.
watch(
  () => page.content,
  (content) => {
    if (!unsaved) {
      draft.value = content;
    }
  },
);

const mode = shallowRef<'write' | 'split' | 'preview'>('split');
const modes = computed(() => [
  { value: 'write' as const, label: t('pages.mode.write') },
  { value: 'split' as const, label: t('pages.mode.split') },
  { value: 'preview' as const, label: t('pages.mode.preview') },
]);

const ICONS = [
  'files',
  'book',
  'note',
  'star',
  'rocket',
  'target',
  'flag',
  'bookmark',
  'globe',
  'heart',
  'briefcase',
  'calendar',
  'users',
  'settings',
  'help',
  'ai',
];
const iconOpen = shallowRef(false);
const moreOpen = shallowRef(false);
const starred = computed(() => ws.value.favorites.includes(`page:${page.id}`));
const projectOptions = computed(() => [
  { value: '', label: t('pages.noProject') },
  ...Object.values(ws.value.projects)
    .filter((p) => p.kind === 'project' && !p.archived)
    .map((p) => ({ value: p.id, label: p.name })),
]);
const projectId = computed({
  get: () => page.projectId ?? '',
  set: (value: string) => void run(ctx, 'page.update', { id: page.id, projectId: value }),
});
const author = computed(() => ws.value.users[page.authorId]);
const updated = computed(() =>
  new Date(page.updatedAt).toLocaleString(locale.value, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
);

async function apply(edit: (text: string, start: number, end: number) => Edit) {
  const el = area();
  if (!el) {
    return;
  }
  const e = edit(draft.value, el.selectionStart, el.selectionEnd);
  draft.value = e.text;
  changed();
  await nextTick();
  el.focus();
  el.setSelectionRange(e.start, e.end);
}

const TOOLS = computed(() => [
  { icon: 'bold', label: t('pages.md.bold'), edit: (s: string, a: number, b: number) => wrap(s, a, b, '**', '**', t('pages.md.text')) },
  { icon: 'italic', label: t('pages.md.italic'), edit: (s: string, a: number, b: number) => wrap(s, a, b, '_', '_', t('pages.md.text')) },
  { icon: 'heading', label: t('pages.md.heading'), edit: (s: string, a: number, b: number) => prefixLines(s, a, b, '## ') },
  { icon: 'list', label: t('pages.md.list'), edit: (s: string, a: number, b: number) => prefixLines(s, a, b, '- ') },
  { icon: 'form', label: t('pages.md.checklist'), edit: (s: string, a: number, b: number) => prefixLines(s, a, b, '- [ ] ') },
  {
    icon: 'link',
    label: t('pages.md.link'),
    edit: (s: string, a: number, b: number) => wrap(s, a, b, '[', '](https://)', t('pages.md.text')),
  },
  {
    icon: 'code',
    label: t('pages.md.code'),
    edit: (s: string, a: number, b: number) =>
      s.slice(a, b).includes('\n') ? wrap(s, a, b, '```\n', '\n```', '') : wrap(s, a, b, '`', '`', t('pages.md.code')),
  },
]);

// The "/" menu at the start of a line.
const SLASH = [
  { id: 'heading', icon: 'heading', snippet: '## |' },
  { id: 'list', icon: 'list', snippet: '- |' },
  { id: 'checklist', icon: 'form', snippet: '- [ ] |' },
  { id: 'quote', icon: 'quote', snippet: '> |' },
  { id: 'code', icon: 'code', snippet: '```\n|\n```' },
  { id: 'divider', icon: 'divider', snippet: '---\n|' },
  { id: 'task', icon: 'check-circle', snippet: '' },
] as const;
const slash = shallowRef<{ from: number; caret: number; query: string }>();
const slashIndex = shallowRef(0);
const taskSearch = shallowRef<string>();
const slashItems = computed(() =>
  SLASH.filter(
    (s) =>
      !slash.value?.query || s.id.startsWith(slash.value.query) || t(`pages.slash.${s.id}`).toLowerCase().startsWith(slash.value.query),
  ),
);
const taskHits = computed(() => {
  const q = (taskSearch.value ?? '').toLowerCase();
  return Object.values(ws.value.tasks)
    .filter((x) => x.name.toLowerCase().includes(q))
    .slice(0, 8);
});

function onInput(e: Event) {
  const el = area();
  if (e.target !== el) {
    return;
  }
  const at = el ? slashAt(el.value, el.selectionStart) : undefined;
  slash.value = at && el ? { ...at, caret: el.selectionStart } : undefined;
  slashIndex.value = 0;
  taskSearch.value = undefined;
}

function pickSlash(index: number) {
  const item = slashItems.value[index];
  const at = slash.value;
  if (!item || !at) {
    return;
  }
  if (item.id === 'task') {
    taskSearch.value = '';
    return;
  }
  slash.value = undefined;
  void apply((s) => insertAt(s, at.from, at.caret, item.snippet));
}

function linkTask(id: string, name: string) {
  const at = slash.value;
  slash.value = undefined;
  taskSearch.value = undefined;
  if (at) {
    void apply((s) => insertAt(s, at.from, at.caret, `[${name.replace(/[[\]]/g, '')}](task:${id}) |`));
  }
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && taskSearch.value !== undefined) {
    e.stopPropagation();
    slash.value = undefined;
    taskSearch.value = undefined;
    return;
  }
  if (!slash.value || taskSearch.value !== undefined || !slashItems.value.length) {
    return;
  }
  const n = slashItems.value.length;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    slashIndex.value = (slashIndex.value + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
  } else if (e.key === 'Enter' || e.key === 'Tab') {
    pickSlash(slashIndex.value);
  } else if (e.key === 'Escape') {
    slash.value = undefined;
  } else {
    return;
  }
  e.preventDefault();
  e.stopPropagation();
}

// Checklist items to tasks.
const convertOpen = shallowRef(false);
const convertProject = shallowRef('');
const openItems = computed(() => openChecklistItems(page.content).length);
function startConvert() {
  moreOpen.value = false;
  convertProject.value = page.projectId ?? '';
  convertOpen.value = true;
}
async function convert() {
  if (unsaved) {
    await saveNow(page.id, draft.value);
  }
  const ids = await run<string[]>(ctx, 'page.checklistToTasks', { id: page.id, projectId: convertProject.value });
  convertOpen.value = false;
  if (ids) {
    ctx.ui.toast({ kind: 'success', text: 'pages.converted', params: { n: ids.length } });
  }
}

async function remove() {
  moreOpen.value = false;
  if (await run(ctx, 'page.delete', { id: page.id })) {
    ctx.ui.toast({ kind: 'info', text: 'pages.deleted' });
    await ctx.ui.navigate('/pages');
  }
}

const comment = shallowRef('');
async function send() {
  const text = comment.value.trim();
  if (text && (await ctx.commands.execute('comment.add', { targetType: 'page', targetId: page.id, text })).ok) {
    comment.value = '';
  }
}
</script>

<template>
  <article class="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-6" data-testid="page-editor">
    <header class="flex flex-wrap items-center gap-2">
      <OvPopover v-model:open="iconOpen" :width="232" :label="t('pages.icon')">
        <template #trigger="{ toggle }">
          <OvIconButton :label="t('pages.icon')" @click="toggle"><OvIcon :name="page.icon || 'files'" :size="22" /></OvIconButton>
        </template>
        <template #default="{ close }">
          <div class="grid grid-cols-6 gap-1 p-1">
            <OvIconButton
              v-for="name in ICONS"
              :key="name"
              size="sm"
              :label="name"
              @click="
                run(ctx, 'page.update', { id: page.id, icon: name });
                close();
              "
            >
              <OvIcon :name="name" />
            </OvIconButton>
          </div>
        </template>
      </OvPopover>
      <div class="min-w-0 flex-1">
        <OvInlineText
          :value="page.title"
          size="xl"
          :label="t('pages.title')"
          :placeholder="t('pages.untitled')"
          data-testid="page-title"
          @commit="run(ctx, 'page.update', { id: page.id, title: $event })"
        />
      </div>
      <OvIconButton
        :label="starred ? t('pages.unstar') : t('pages.star')"
        :class="starred ? 'opacity-100' : 'opacity-50'"
        @click="run(ctx, 'favorite.toggle', { ref: `page:${page.id}` })"
      >
        <OvIcon name="star" />
      </OvIconButton>
      <OvPopover v-model:open="moreOpen" :width="260" align="end" :label="t('pages.more')">
        <template #trigger="{ toggle }">
          <OvIconButton :label="t('pages.more')" @click="toggle"><OvIcon name="more" /></OvIconButton>
        </template>
        <OvMenu>
          <OvMenuItem
            @select="
              moreOpen = false;
              run(ctx, 'page.exportMarkdown', { id: page.id });
            "
          >
            <OvIcon name="download" />{{ t('pages.export') }}
          </OvMenuItem>
          <OvMenuItem @select="startConvert"><OvIcon name="check-circle" />{{ t('pages.toTasksCount', { n: openItems }) }}</OvMenuItem>
          <OvMenuItem @select="remove"><OvIcon name="delete" />{{ t('pages.delete') }}</OvMenuItem>
        </OvMenu>
      </OvPopover>
    </header>

    <div class="flex flex-wrap items-center gap-3 text-sm opacity-80">
      <span v-if="author">{{ t('pages.byline', { name: author.name, date: updated }) }}</span>
      <span class="flex items-center gap-2">
        <OvIcon name="project" />
        <OvSelect v-model="projectId" :options="projectOptions" :label="t('pages.project')" size="sm" />
      </span>
      <OvButton v-if="page.projectId && ws.projects[page.projectId]" variant="bare" :to="`/projects/${page.projectId}`" class="underline">{{
        t('pages.openProject')
      }}</OvButton>
    </div>

    <div class="flex flex-wrap items-center gap-1 border-b border-base-300 pb-2">
      <template v-if="mode !== 'preview'">
        <OvIconButton v-for="tool in TOOLS" :key="tool.icon" size="sm" :label="tool.label" @click="apply(tool.edit)"
          ><OvIcon :name="tool.icon"
        /></OvIconButton>
        <span class="ml-2 hidden text-xs opacity-60 sm:inline">{{ t('pages.slashHint') }}</span>
      </template>
      <div class="ml-auto">
        <OvSegmentedControl v-model="mode" :options="modes" :label="t('pages.mode.label')" />
      </div>
    </div>

    <div class="grid gap-6" :class="mode === 'split' ? 'lg:grid-cols-2' : ''">
      <div v-show="mode !== 'preview'" ref="box" class="relative" @input="onInput" @keydown.capture="onKey">
        <MentionTextarea
          v-model="draft"
          :rows="18"
          :label="t('pages.content')"
          :placeholder="t('pages.placeholder')"
          data-testid="page-content"
          @update:model-value="changed"
        />
        <div
          v-if="slash && (taskSearch !== undefined || slashItems.length)"
          role="listbox"
          class="absolute top-2 right-2 z-30 w-64 rounded-box border border-base-300 bg-base-100 p-1 shadow-xl"
        >
          <template v-if="taskSearch !== undefined">
            <OvInput
              v-model="taskSearch"
              size="sm"
              autofocus
              :aria-label="t('pages.slash.findTask')"
              :placeholder="t('pages.slash.findTask')"
            />
            <OvButton
              v-for="x in taskHits"
              :key="x.id"
              variant="bare"
              class="flex w-full items-center gap-2 truncate rounded-md px-2 py-1.5 text-left text-sm hover:bg-base-200"
              @mousedown.prevent="linkTask(x.id, x.name)"
            >
              <OvIcon name="check-circle" :size="14" />{{ x.name }}
            </OvButton>
          </template>
          <template v-else>
            <OvButton
              v-for="(item, i) in slashItems"
              :key="item.id"
              variant="bare"
              role="option"
              :aria-selected="i === slashIndex"
              class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm"
              :class="i === slashIndex ? 'bg-base-200' : ''"
              @mousedown.prevent="pickSlash(i)"
            >
              <OvIcon :name="item.icon" :size="14" />{{ t(`pages.slash.${item.id}`) }}
            </OvButton>
          </template>
        </div>
      </div>
      <div v-show="mode !== 'write'" class="min-w-0 rounded-box border border-base-300 px-5 py-4" data-testid="page-preview">
        <OvMarkdown v-if="draft.trim()" :text="draft" />
        <p v-else class="opacity-50">{{ t('pages.previewEmpty') }}</p>
      </div>
    </div>

    <section class="mt-4 flex flex-col gap-3 border-t border-base-300 pt-4">
      <h2 class="font-semibold">{{ t('pages.comments') }}</h2>
      <ActivityFeed :target="{ type: 'page', id: page.id }" />
      <MentionTextarea v-model="comment" :rows="2" :label="t('pages.addComment')" :placeholder="t('pages.addComment')" @submit="send" />
      <div>
        <OvButton size="sm" variant="primary" :disabled="!comment.trim()" @click="send"
          ><OvIcon name="send" />{{ t('pages.send') }}</OvButton
        >
      </div>
    </section>

    <OvDialog v-model:open="convertOpen" :label="t('pages.toTasks')" :close-label="t('pages.cancel')">
      <div class="flex flex-col gap-3 p-5">
        <h2 class="text-lg font-semibold">{{ t('pages.toTasks') }}</h2>
        <p class="text-sm opacity-70">{{ t('pages.toTasksText', { n: openItems }) }}</p>
        <OvSelect
          v-model="convertProject"
          :options="[{ value: '', label: t('pages.chooseProject') }, ...projectOptions.slice(1)]"
          :label="t('pages.chooseProject')"
        />
        <div class="flex justify-end gap-2">
          <OvButton variant="ghost" @click="convertOpen = false">{{ t('pages.cancel') }}</OvButton>
          <OvButton variant="primary" :disabled="!convertProject || !openItems" @click="convert">{{ t('pages.convert') }}</OvButton>
        </div>
      </div>
    </OvDialog>
  </article>
</template>
