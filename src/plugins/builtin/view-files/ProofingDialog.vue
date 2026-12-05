<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Attachment, PluginContext, Workspace } from '@/plugin-api';
import { OvButton, OvCheck, OvDialog, OvIcon, OvIconButton, OvInput } from '@/shared/ui';

/**
 * Proofing of an image: numbered pins on the picture, the notes beside it. A click on the image places a new pin and
 * asks for its note; each note is a subtask, so ticking it off here or in the task marks it done.
 */
const open = defineModel<boolean>('open', { required: true });
const { ctx, attachment } = defineProps<{ ctx: PluginContext; attachment: Attachment }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const notes = computed(() =>
  (ws.value.attachments[attachment.id]?.annotations ?? []).map((a, i) => ({ ...a, n: i + 1, task: ws.value.tasks[a.taskId] })),
);
const draft = shallowRef<{ x: number; y: number }>();
const text = shallowRef('');
const form = useTemplateRef<HTMLElement>('form');

async function place(e: MouseEvent) {
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
  draft.value = { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height };
  await nextTick();
  form.value?.querySelector('input')?.focus();
}
async function save() {
  if (!draft.value || !text.value.trim()) {
    return;
  }
  const r = await ctx.commands.execute('attachment.annotate', { id: attachment.id, ...draft.value, text: text.value });
  if (r.ok) {
    draft.value = undefined;
    text.value = '';
  }
}
const pin = (x: number, y: number) => ({ left: `${x * 100}%`, top: `${y * 100}%` });
</script>

<template>
  <OvDialog v-model:open="open" :label="t('view-files.proofTitle', { name: attachment.name })" :close-label="t('view-files.close')">
    <div class="flex items-center gap-2 border-b border-base-300 px-5 py-3">
      <h2 class="min-w-0 flex-1 truncate font-semibold">{{ t('view-files.proofTitle', { name: attachment.name }) }}</h2>
      <OvIconButton size="sm" :label="t('view-files.close')" @click="open = false"><OvIcon name="close" /></OvIconButton>
    </div>
    <div class="flex max-h-[75vh] flex-col gap-4 overflow-y-auto p-4" data-testid="proofing">
      <p class="text-xs opacity-60">{{ t('view-files.proofHint') }}</p>
      <!-- the image and its pins: a click anywhere places a new one -->
      <div class="relative cursor-crosshair self-center" data-testid="proofing-image" @click="place">
        <img :src="attachment.url" :alt="attachment.name" class="max-h-[50vh] max-w-full rounded-md" draggable="false" />
        <span
          v-for="note in notes"
          :key="note.id"
          class="absolute grid size-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full text-xs font-bold shadow-md ring-2 ring-base-100"
          :class="note.task?.completed ? 'bg-success text-success-content' : 'bg-primary text-primary-content'"
          :style="pin(note.x, note.y)"
          aria-hidden="true"
          >{{ note.n }}</span
        >
        <span
          v-if="draft"
          class="absolute size-6 -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full bg-warning ring-2 ring-base-100"
          :style="pin(draft.x, draft.y)"
          aria-hidden="true"
        />
      </div>
      <form v-if="draft" ref="form" class="flex gap-2" @submit.prevent="save">
        <OvInput
          v-model="text"
          size="sm"
          :placeholder="t('view-files.proofNote')"
          :aria-label="t('view-files.proofNote')"
          data-testid="proofing-text"
        />
        <OvButton size="sm" variant="primary" :disabled="!text.trim()" data-testid="proofing-save" @click="save">{{
          t('view-files.proofSave')
        }}</OvButton>
      </form>
      <ol class="flex flex-col gap-1">
        <li v-for="note in notes" :key="note.id" class="group flex items-center gap-2 rounded-md px-2 py-1 hover:bg-base-200">
          <span class="w-5 text-right text-xs font-bold opacity-60">{{ note.n }}</span>
          <OvCheck
            :model-value="!!note.task?.completed"
            :label="note.task?.name ?? ''"
            @update:model-value="ctx.commands.execute('task.complete', { id: note.taskId })"
          />
          <span class="min-w-0 flex-1 truncate text-sm" :class="{ 'line-through opacity-60': note.task?.completed }">{{
            note.task?.name
          }}</span>
          <OvIconButton
            size="xs"
            class="opacity-0 group-hover:opacity-100 focus:opacity-100"
            :label="t('view-files.proofRemove', { n: note.n })"
            @click="ctx.commands.execute('attachment.removeAnnotation', { id: attachment.id, annotationId: note.id })"
            ><OvIcon name="close"
          /></OvIconButton>
        </li>
        <li v-if="!notes.length" class="text-sm opacity-60">{{ t('view-files.proofNone') }}</li>
      </ol>
    </div>
  </OvDialog>
</template>
