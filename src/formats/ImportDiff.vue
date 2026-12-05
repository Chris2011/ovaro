<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { OvButton, OvChip, OvIcon, OvToggle } from '@/shared/ui';
import type { DiffKind, ImportSelection, ProjectDiff, WorkspaceDiff } from './diff';

/**
 * The comparison of an import file with the open workspace: per project its tasks as new, changed (which fields;
 * ✓ completed / ↺ reopened in the file), only here (deleted in the file or added here) or the same. New and changed
 * are chosen by default, deleting what is only here is not.
 */
const { diff } = defineProps<{ diff: WorkspaceDiff }>();
const emit = defineEmits<{ apply: [selection: ImportSelection]; cancel: [] }>();
const { t } = useI18n();

const take = shallowRef(
  new Set(diff.projects.flatMap((p) => p.tasks.filter((x) => x.kind === 'new' || x.kind === 'changed').map((x) => x.id))),
);
const remove = shallowRef(new Set<string>());
const projects = shallowRef(new Set(diff.projects.filter((p) => p.kind !== 'same').map((p) => p.id)));
const showSame = shallowRef(false);
const open = shallowRef(new Set(diff.projects.filter((p) => p.kind !== 'same').map((p) => p.id)));

const KIND_COLOR: Record<DiffKind, string> = { new: 'green', changed: 'blue', onlyHere: 'red', same: 'cool-gray' };
const totals = computed(() => {
  const all = diff.projects.flatMap((p) => p.tasks);
  return {
    new: all.filter((x) => x.kind === 'new').length,
    changed: all.filter((x) => x.kind === 'changed').length,
    checked: all.filter((x) => x.completion === 'checked').length,
    onlyHere: all.filter((x) => x.kind === 'onlyHere').length,
    same: all.filter((x) => x.kind === 'same').length,
  };
});

const flip = (set: Set<string>, id: string, on: boolean) => {
  const next = new Set(set);
  if (on) {
    next.add(id);
  } else {
    next.delete(id);
  }
  return next;
};
const visible = (p: ProjectDiff) => p.tasks.filter((x) => showSame.value || x.kind !== 'same');
function setAll(p: ProjectDiff, kind: 'take' | 'remove', on: boolean) {
  const ids = p.tasks.filter((x) => (kind === 'take' ? x.kind === 'new' || x.kind === 'changed' : x.kind === 'onlyHere')).map((x) => x.id);
  const target = kind === 'take' ? take : remove;
  target.value = ids.reduce((s, id) => flip(s, id, on), target.value);
}
function apply() {
  emit('apply', { take: [...take.value], remove: [...remove.value], projects: [...projects.value] });
}
</script>

<template>
  <section class="flex flex-col gap-4" data-testid="import-diff">
    <div class="flex flex-wrap items-center gap-2 text-sm">
      <OvChip color="green">{{ t('data.kinds.new', { n: totals.new }) }}</OvChip>
      <OvChip color="blue">{{ t('data.kinds.changed', { n: totals.changed }) }}</OvChip>
      <OvChip color="green">✓ {{ t('data.kinds.checked', { n: totals.checked }) }}</OvChip>
      <OvChip color="red">{{ t('data.kinds.onlyHere', { n: totals.onlyHere }) }}</OvChip>
      <OvChip color="cool-gray">{{ t('data.kinds.same', { n: totals.same }) }}</OvChip>
      <OvToggle v-model="showSame" class="ml-auto" :label="t('data.showSame')" />
    </div>
    <p v-if="diff.extras.users + diff.extras.fields + diff.extras.tags" class="text-xs opacity-70">
      {{ t('data.extras', { users: diff.extras.users, fields: diff.extras.fields, tags: diff.extras.tags }) }}
    </p>

    <section v-for="p in diff.projects" :key="p.id" class="rounded-box border border-base-300" :data-testid="`diff-project-${p.id}`">
      <header class="flex flex-wrap items-center gap-2 px-4 py-2">
        <OvButton
          variant="bare"
          class="flex min-w-0 flex-1 items-center gap-2 text-left"
          :aria-expanded="open.has(p.id)"
          @click="open = flip(open, p.id, !open.has(p.id))"
        >
          <OvIcon :name="open.has(p.id) ? 'down' : 'next'" />
          <span class="truncate font-medium">{{ p.name }}</span>
          <OvChip :color="KIND_COLOR[p.kind]">{{ t(`data.projectKinds.${p.kind}`) }}</OvChip>
        </OvButton>
        <span class="text-xs opacity-60">{{ t('data.counts', p.counts) }}</span>
        <OvToggle
          v-if="p.changed.length"
          :model-value="projects.has(p.id)"
          :label="t('data.takeProject', { what: p.changed.map((c) => t(`data.projectFields.${c}`)).join(', ') })"
          @update:model-value="(on: boolean) => (projects = flip(projects, p.id, on))"
        />
      </header>
      <div v-if="open.has(p.id)" class="border-t border-base-300">
        <div class="flex flex-wrap gap-2 px-4 py-2 text-xs">
          <OvButton size="xs" variant="ghost" @click="setAll(p, 'take', true)">{{ t('data.takeAll') }}</OvButton>
          <OvButton size="xs" variant="ghost" @click="setAll(p, 'take', false)">{{ t('data.takeNone') }}</OvButton>
          <OvButton v-if="p.counts.onlyHere" size="xs" variant="ghost" class="text-error" @click="setAll(p, 'remove', true)">{{
            t('data.removeAll')
          }}</OvButton>
        </div>
        <ul class="max-h-[50vh] overflow-y-auto">
          <li
            v-for="x in visible(p)"
            :key="x.id"
            class="flex items-center gap-2 border-t border-base-200 px-4 py-1.5 text-sm"
            :style="{ paddingLeft: `${16 + x.depth * 20}px` }"
            :data-testid="`diff-task-${x.kind}`"
          >
            <OvToggle
              v-if="x.kind === 'new' || x.kind === 'changed'"
              :model-value="take.has(x.id)"
              :label="''"
              :aria-label="t('data.take', { name: x.name })"
              @update:model-value="(on: boolean) => (take = flip(take, x.id, on))"
            />
            <OvToggle
              v-else-if="x.kind === 'onlyHere'"
              :model-value="remove.has(x.id)"
              :label="''"
              :aria-label="t('data.remove', { name: x.name })"
              @update:model-value="(on: boolean) => (remove = flip(remove, x.id, on))"
            />
            <span v-else class="w-9" />
            <OvIcon :name="x.completed ? 'check-circle' : 'circle'" :size="14" :class="x.completed ? 'text-success' : 'opacity-40'" />
            <span class="min-w-0 flex-1 truncate" :class="{ 'line-through opacity-60': x.kind === 'onlyHere' && remove.has(x.id) }">{{
              x.name || t('task.untitled')
            }}</span>
            <OvChip v-if="x.completion" :color="x.completion === 'checked' ? 'green' : 'orange'">{{
              t(`data.completion.${x.completion}`)
            }}</OvChip>
            <span v-if="x.fields.length && x.kind === 'changed'" class="max-w-64 truncate text-xs opacity-60">{{
              x.fields
                .filter((f) => f !== 'completed')
                .map((f) => t(`data.fields.${f}`))
                .join(', ')
            }}</span>
            <OvChip :color="KIND_COLOR[x.kind]">{{ t(`data.taskKinds.${x.kind}`) }}</OvChip>
          </li>
          <li v-if="!visible(p).length" class="border-t border-base-200 px-4 py-3 text-sm opacity-60">{{ t('data.nothing') }}</li>
        </ul>
      </div>
    </section>

    <div class="flex flex-wrap justify-end gap-2">
      <OvButton @click="emit('cancel')">{{ t('common.cancel') }}</OvButton>
      <OvButton variant="primary" data-testid="import-apply" @click="apply">{{
        t('data.apply', { take: take.size, remove: remove.size })
      }}</OvButton>
    </div>
  </section>
</template>
