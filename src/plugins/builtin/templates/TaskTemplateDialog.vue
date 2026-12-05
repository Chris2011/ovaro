<script setup lang="ts">
import { computed, reactive, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Id, PluginContext, Workspace } from '@/plugin-api';
import { OvButton, OvDialog, OvInput, OvSelect, OvTextarea } from '@/shared/ui';

/** A new task template: name, description, assignee, due date in days and subtasks (one per line). */
const open = defineModel<boolean>('open', { required: true });
const { ctx } = defineProps<{ ctx: PluginContext }>();
const emit = defineEmits<{ created: [id: Id] }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const users = computed(() => [
  { value: '', label: t('templates.nobody') },
  ...Object.values(ws.value.users).map((u) => ({ value: u.id, label: u.name })),
]);
const draft = reactive({ name: '', notes: '', assigneeId: '', due: '' as string | number, subtasks: '' });

watch(open, (v) => v && Object.assign(draft, { name: '', notes: '', assigneeId: '', due: '', subtasks: '' }));

async function save() {
  const data = {
    notes: draft.notes,
    assigneeId: draft.assigneeId || undefined,
    dueOffset: draft.due === '' ? undefined : Number(draft.due),
    values: {},
    tagIds: [],
    subtasks: draft.subtasks
      .split('\n')
      .map((name) => name.trim())
      .filter(Boolean)
      .map((name) => ({ name })),
  };
  const r = await ctx.commands.execute<Id>('template.create', { name: draft.name, data });
  if (r.ok) {
    open.value = false;
    emit('created', r.value);
  } else {
    ctx.ui.toast({ kind: 'error', text: r.error.message });
  }
}
</script>

<template>
  <OvDialog v-model:open="open" :label="t('templates.newTaskTemplate')" :close-label="t('templates.cancel')">
    <form class="flex flex-col gap-3 p-5" @submit.prevent="save">
      <h2 class="font-semibold">{{ t('templates.newTaskTemplate') }}</h2>
      <label class="flex flex-col gap-1 text-sm">{{ t('templates.taskName') }}<OvInput v-model="draft.name" required /></label>
      <label class="flex flex-col gap-1 text-sm"
        >{{ t('templates.taskNotes') }}<OvTextarea v-model="draft.notes" :rows="3" autogrow
      /></label>
      <div class="flex flex-wrap gap-3">
        <label class="flex flex-col gap-1 text-sm"
          >{{ t('templates.assignee') }}<OvSelect v-model="draft.assigneeId" :options="users" :label="t('templates.assignee')"
        /></label>
        <label class="flex flex-col gap-1 text-sm"
          >{{ t('templates.dueInDays') }}<OvInput v-model="draft.due" type="number" class="max-w-28"
        /></label>
      </div>
      <label class="flex flex-col gap-1 text-sm"
        >{{ t('templates.subtasks') }}<OvTextarea v-model="draft.subtasks" :rows="3" autogrow
      /></label>
      <div class="flex justify-end gap-2">
        <OvButton variant="ghost" @click="open = false">{{ t('templates.cancel') }}</OvButton>
        <OvButton variant="primary" type="submit">{{ t('templates.save') }}</OvButton>
      </div>
    </form>
  </OvDialog>
</template>
