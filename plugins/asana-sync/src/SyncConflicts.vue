<script setup lang="ts">
import { computed, onMounted, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext } from '@/plugin-api';
import { OvBadge, OvButton, OvIcon, OvInput, OvSelect, OvTextarea } from '@/shared/ui';
import type { DiffLine } from './merge';
import SyncDiff from './SyncDiff.vue';
import SyncKept from './SyncKept.vue';
import SyncKind from './SyncKind.vue';
import type { Conflict } from './types';

/**
 * Open conflicts of the sync: what changed in Ovaro and in Asana differently since the last sync. Both values side
 * by side with when each changed; the user keeps Ovaro's here only, syncs one side to the other – or, for text and
 * lists, merges both as git does –, or ignores the conflict for good. What is kept or ignored is listed below. Loaded when the page opens and on `load()`.
 */
type Open = Conflict & {
  id: string;
  project: string;
  merged?: {
    value: unknown;
    text: string;
    clean: boolean;
    choose?: boolean;
    choices?: { value: string; label: string }[];
    diff?: DiffLine[];
  };
  localDiff?: DiffLine[];
  remoteDiff?: DiffLine[];
};
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t, locale } = useI18n();
const all = shallowRef<Open[]>([]);
const list = computed(() => all.value.filter((c) => !c.kept));
const kept = computed(() => all.value.filter((c) => c.kept && !c.ignored));
const ignored = computed(() => all.value.filter((c) => c.ignored));
/** The merged text, as the user edits it, per conflict. */
const drafts = shallowRef<Record<string, string>>({});

async function load() {
  const r = await ctx.commands.execute<Open[]>('asana-sync.conflicts');
  all.value = r.ok ? r.value : [];
  drafts.value = Object.fromEntries(list.value.filter(edited).map((c) => [keyOf(c), String(c.merged!.value ?? '')]));
}
onMounted(load);
defineExpose({ load, count: computed(() => list.value.length) });

const keyOf = (c: Open) => `${c.id}-${c.key}`;
const isText = (c: Open) => !!c.merged && (c.key === 'name' || c.key === 'notes');
/** Merged values the user edits or picks before merging. */
const edited = (c: Open) => isText(c) || !!c.merged?.choose;
const isDate = (c: Open) => c.key === 'dueOn' || c.key === 'startOn';
const isList = (c: Open) => ['tags', 'followers', 'dependencies', 'taskOrder', 'sectionOrder'].includes(c.key);
const resolve = (c: Open, keep: 'here' | 'ignore' | 'ovaro' | 'asana') =>
  ctx.commands.execute('asana-sync.resolve', { id: c.id, key: c.key, keep }).then(load);
const merge = (c: Open) =>
  ctx.commands
    .execute('asana-sync.resolve', {
      id: c.id,
      key: c.key,
      keep: 'merge',
      value: edited(c) ? drafts.value[keyOf(c)] || null : c.merged!.value,
    })
    .then(load);
const setDraft = (c: Open, text: string) => (drafts.value = { ...drafts.value, [keyOf(c)]: text });
const label = (c: Conflict) => c.label ?? t(`asana-sync.keys.${c.key}`);
const when = (iso: string) =>
  iso ? new Date(iso).toLocaleString(locale.value, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
const newer = (a: string, b: string) => !!a && !!b && a > b;
</script>

<template>
  <div>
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
      <p class="mb-1 text-sm opacity-70">{{ t('asana-sync.conflictsHint') }}</p>
      <p class="mb-3 text-xs opacity-60">{{ t('asana-sync.diffHint') }}</p>
      <ul class="flex flex-col gap-3">
        <li v-for="c in list" :key="keyOf(c)" class="rounded-box bg-base-100 p-3 text-sm" data-testid="asana-conflict">
          <div class="mb-2 flex items-start gap-2">
            <p class="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 font-medium">
              <SyncKind :kind="c.key === 'deleted' || c.key === 'deletedThere' ? 'deleted' : 'changed'" />
              <span v-if="c.project" class="font-normal opacity-60" data-testid="asana-conflict-project">{{ c.project }} ›</span>
              {{ c.name }} <span class="font-normal opacity-60">· {{ label(c) }}</span>
            </p>
            <OvButton size="sm" variant="ghost" data-testid="asana-ignore" @click="resolve(c, 'ignore')">
              <OvIcon name="eye-off" />{{ t('asana-sync.ignore') }}
            </OvButton>
          </div>
          <template v-if="c.key === 'deleted' || c.key === 'deletedThere'">
            <p class="mb-2 opacity-80">{{ t(c.key === 'deleted' ? 'asana-sync.deletedHere' : 'asana-sync.deletedThere') }}</p>
            <div class="flex flex-wrap gap-2">
              <OvButton size="sm" data-testid="asana-keep-here" @click="resolve(c, 'here')">{{
                t(c.key === 'deleted' ? 'asana-sync.deletedHereOnly' : 'asana-sync.keepHere')
              }}</OvButton>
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
              <SyncDiff v-if="c.localDiff" :lines="c.localDiff" :counted="isList(c)" />
              <span v-else class="break-words whitespace-pre-line">{{ c.localText }}</span>
              <div class="mt-auto flex flex-wrap gap-2">
                <OvButton size="sm" data-testid="asana-keep-here" @click="resolve(c, 'here')">{{ t('asana-sync.keepHere') }}</OvButton>
                <OvButton size="sm" data-testid="asana-keep-ovaro" @click="resolve(c, 'ovaro')">{{ t('asana-sync.keepOvaro') }}</OvButton>
              </div>
            </div>
            <div class="flex flex-col gap-1 rounded-box border border-base-300 p-2">
              <span class="flex items-center gap-1 text-xs opacity-60">
                {{ t('asana-sync.inAsana') }}
                <template v-if="c.remoteAt">· {{ t('asana-sync.changedAt', { when: when(c.remoteAt) }) }}</template>
                <OvBadge v-if="newer(c.remoteAt, c.localAt)" tone="primary">{{ t('asana-sync.newer') }}</OvBadge>
              </span>
              <SyncDiff v-if="c.remoteDiff" :lines="c.remoteDiff" :counted="isList(c)" />
              <span v-else class="break-words whitespace-pre-line">{{ c.remoteText }}</span>
              <OvButton size="sm" class="mt-auto self-start" data-testid="asana-take-asana" @click="resolve(c, 'asana')">{{
                t('asana-sync.takeAsana')
              }}</OvButton>
            </div>
            <div
              v-if="c.merged"
              class="flex flex-col gap-1 rounded-box border border-primary/40 p-2 sm:col-span-2"
              data-testid="asana-merge"
            >
              <span class="text-xs opacity-60">{{ t('asana-sync.merged') }}</span>
              <template v-if="isText(c)">
                <OvTextarea
                  :model-value="drafts[keyOf(c)] ?? ''"
                  :rows="c.key === 'notes' ? 4 : 2"
                  autogrow
                  :aria-label="t('asana-sync.merged')"
                  data-testid="asana-merge-text"
                  @update:model-value="setDraft(c, $event)"
                />
                <p v-if="!c.merged.clean" class="text-xs text-warning">{{ t('asana-sync.mergeBoth') }}</p>
              </template>
              <template v-else-if="c.merged.choose">
                <OvInput
                  v-if="isDate(c)"
                  type="date"
                  :model-value="drafts[keyOf(c)] ?? ''"
                  class="max-w-48"
                  :aria-label="t('asana-sync.mergePick')"
                  data-testid="asana-merge-pick"
                  @update:model-value="setDraft(c, String($event ?? ''))"
                />
                <OvSelect
                  v-else
                  :model-value="drafts[keyOf(c)] ?? ''"
                  :options="c.merged.choices ?? []"
                  :label="t('asana-sync.mergePick')"
                  data-testid="asana-merge-pick"
                  @update:model-value="setDraft(c, $event)"
                />
                <p class="text-xs opacity-70">{{ t('asana-sync.mergeChoose') }}</p>
              </template>
              <SyncDiff v-else-if="c.merged.diff" :lines="c.merged.diff" :counted="isList(c)" />
              <span v-else class="break-words">{{ c.merged.text }}</span>
              <OvButton size="sm" variant="primary" class="self-start" data-testid="asana-merge-apply" @click="merge(c)">
                <OvIcon name="merge" />{{ t('asana-sync.merge') }}
              </OvButton>
            </div>
          </div>
        </li>
      </ul>
    </section>
    <SyncKept v-if="kept.length" :list="kept" @sync="resolve" />
    <SyncKept v-if="ignored.length" :list="ignored" ignored @sync="resolve" />
  </div>
</template>
