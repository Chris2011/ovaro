<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext, Project, Workspace } from '@/plugin-api';
import { OvEmpty, OvMarkdown, OvSegmentedControl, OvTextarea } from '@/shared/ui';
import { noteOf } from './note';

/** The Note tab: one Markdown document per project; edit or preview, saved when the editor loses focus. */
const { ctx, project } = defineProps<{ ctx: PluginContext; project: Project }>();
const { t, locale } = useI18n();
const note = computed(() => noteOf(ctx.workspace.get() as Workspace, project.id));
const draft = shallowRef(note.value?.content ?? '');
const mode = shallowRef<'edit' | 'preview'>(draft.value.trim() ? 'preview' : 'edit');
const modes = computed(() => [
  { value: 'edit' as const, label: t('view-note.edit') },
  { value: 'preview' as const, label: t('view-note.preview') },
]);
const saved = computed(() =>
  note.value
    ? t('view-note.saved', {
        time: new Date(note.value.updatedAt).toLocaleString(locale.value, {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }),
      })
    : '',
);

// Undo / redo (or another device) change the note: show it, unless I am typing.
watch(
  () => note.value?.content ?? '',
  (content) => {
    if (mode.value === 'preview') {
      draft.value = content;
    }
  },
);

function save() {
  if (draft.value !== (note.value?.content ?? '')) {
    void ctx.commands.execute('note.save', { projectId: project.id, content: draft.value });
  }
}
watch(mode, (m) => m === 'preview' && save());
onBeforeUnmount(save);
</script>

<template>
  <div class="mx-auto flex max-w-3xl flex-col gap-4 px-6 py-6">
    <div class="flex items-center gap-3">
      <OvSegmentedControl v-model="mode" :options="modes" :label="t('view-note.mode')" test-id-prefix="note-mode" />
      <span class="text-xs opacity-60" aria-live="polite">{{ saved }}</span>
    </div>
    <OvTextarea
      v-if="mode === 'edit'"
      v-model="draft"
      :rows="16"
      autogrow
      :aria-label="t('view-note.name')"
      :placeholder="t('view-note.placeholder')"
      data-testid="note-editor"
      @blur="save"
    />
    <OvMarkdown v-else-if="draft.trim()" :text="draft" />
    <OvEmpty v-else icon="note" :title="t('view-note.empty')" :text="t('view-note.emptyText')" />
  </div>
</template>
