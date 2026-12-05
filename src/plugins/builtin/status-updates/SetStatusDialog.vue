<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { MentionTextarea, type PluginContext, type Project, type StatusColor, type Workspace } from '@/plugin-api';
import { OvButton, OvDialog, OvIcon, OvInput, OvSegmentedControl } from '@/shared/ui';
import { draftSummary, PROJECT_STATUSES, statusTemplate, type SummaryLabels } from './summary';

/** "Set status": colour, title and the report (template sections; "Draft from project" fills them in). */
const open = defineModel<boolean>('open', { required: true });
const { ctx, project } = defineProps<{ ctx: PluginContext; project: Project }>();
const { t } = useI18n();
const status = shallowRef<StatusColor>('on_track');
const title = shallowRef('');
const text = shallowRef('');
const posting = shallowRef(false);

const labels = computed<SummaryLabels>(() => ({
  summary: t('status-updates.sections.summary'),
  done: t('status-updates.sections.done'),
  next: t('status-updates.sections.next'),
  blockers: t('status-updates.sections.blockers'),
  numbers: (n) => t('status-updates.numbers', n),
}));
const options = computed(() => PROJECT_STATUSES.map((value) => ({ value, label: t(`status.${value}`) })));

watch(open, (isOpen) => {
  if (isOpen) {
    const ws = ctx.workspace.get() as Workspace;
    status.value = (project.statusId && ws.statusUpdates[project.statusId]?.status) || 'on_track';
    title.value = '';
    text.value = statusTemplate(labels.value);
  }
});

const draft = () => (text.value = draftSummary(ctx.workspace.get() as Workspace, project.id, labels.value));

async function post() {
  posting.value = true;
  const result = await ctx.commands.execute('status.post', {
    targetType: 'project',
    targetId: project.id,
    status: status.value,
    title: title.value,
    text: text.value,
  });
  posting.value = false;
  if (result.ok) {
    open.value = false;
  } else {
    ctx.ui.toast({ kind: 'error', text: result.error.message });
  }
}
</script>

<template>
  <OvDialog v-model:open="open" :label="t('status-updates.set')" :close-label="t('common.close')">
    <form class="flex flex-col gap-4 p-5" @submit.prevent="post">
      <h2 class="font-display text-xl font-semibold">{{ t('status-updates.set') }}</h2>
      <OvSegmentedControl
        v-model="status"
        :options="options"
        :label="t('status-updates.status')"
        class="flex-wrap"
        test-id-prefix="status"
      />
      <OvInput
        v-model="title"
        required
        :aria-label="t('status-updates.title')"
        :placeholder="t('status-updates.titlePlaceholder')"
        data-testid="status-title"
      />
      <MentionTextarea v-model="text" :label="t('status-updates.text')" :rows="12" />
      <div class="flex flex-wrap items-center gap-2">
        <OvButton variant="ghost" size="sm" @click="draft"><OvIcon name="ai" />{{ t('status-updates.draft') }}</OvButton>
        <span class="flex-1" />
        <OvButton variant="ghost" size="sm" @click="open = false">{{ t('common.cancel') }}</OvButton>
        <OvButton variant="primary" size="sm" type="submit" :disabled="posting || !title.trim()" data-testid="status-post">{{
          t('status-updates.post')
        }}</OvButton>
      </div>
    </form>
  </OvDialog>
</template>
