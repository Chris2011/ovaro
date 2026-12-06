<script setup lang="ts">
import { computed, onMounted, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import type { PluginContext, StatusColor } from '@/plugin-api';
import { OvButton, OvIcon, OvSegmentedControl, OvTextarea } from '@/shared/ui';

/** "Draft status update with AI": the model writes it from the project's data; you edit it and post it. */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const route = useRoute();
const projectId = String(route.params.projectId);
const { t } = useI18n();
const project = computed(() => ctx.workspace.get().projects[projectId]);
const status = shallowRef<StatusColor>('on_track');
const text = shallowRef('');
const busy = shallowRef(false);
const error = shallowRef<string>();
const options = computed(() => (['on_track', 'at_risk', 'off_track'] as const).map((value) => ({ value, label: t(`status.${value}`) })));

async function draft() {
  busy.value = true;
  error.value = undefined;
  const r = await ctx.commands.execute<{ status: StatusColor; text: string }>('ai-assists.draftStatus', { projectId });
  busy.value = false;
  if (r.ok) {
    status.value = r.value.status;
    text.value = r.value.text;
  } else {
    error.value = r.error.message;
  }
}
async function post() {
  const title = t('ai-assists.status.title', { project: project.value?.name ?? '' });
  const hasStatus = ctx.commands.list().some((c) => c.id === 'status.post');
  const r = hasStatus
    ? await ctx.commands.execute('status.post', {
        targetType: 'project',
        targetId: projectId,
        status: status.value,
        title,
        text: text.value,
      })
    : await ctx.commands.execute('comment.add', {
        targetType: 'project',
        targetId: projectId,
        text: `**${title}** (${t(`status.${status.value}`)})\n\n${text.value}`,
      });
  if (r.ok) {
    await ctx.ui.navigate(`/projects/${projectId}`);
  }
}
onMounted(draft);
</script>

<template>
  <section class="mx-auto max-w-3xl px-6 py-8">
    <h1 class="mb-4 flex items-center gap-2 font-display text-2xl">
      <OvIcon name="ai" :size="22" class="text-primary" />{{ t('ai-assists.status.heading', { project: project?.name ?? '' }) }}
    </h1>
    <OvSegmentedControl v-model="status" :options="options" :label="t('ai-assists.status.color')" />
    <OvTextarea v-model="text" class="mt-3" :rows="14" :aria-label="t('ai-assists.status.text')" />
    <p v-if="busy" class="mt-2 text-sm opacity-70">{{ t('ai-assists.thinking') }}</p>
    <p v-if="error" class="mt-2 text-sm text-error">{{ error }}</p>
    <div class="mt-3 flex gap-2">
      <OvButton variant="primary" :disabled="!text.trim()" @click="post">{{ t('ai-assists.status.post') }}</OvButton>
      <OvButton :disabled="busy" @click="draft">{{ t('ai-assists.status.again') }}</OvButton>
    </div>
  </section>
</template>
