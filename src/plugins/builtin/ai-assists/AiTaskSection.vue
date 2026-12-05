<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext, Task } from '@/plugin-api';
import { OvButton, OvIcon, OvMarkdown, OvToggle } from '@/shared/ui';

/**
 * AI helpers in the task pane: summarise the task and its comments, suggest subtasks (pick which to add), rewrite the
 * description. Nothing changes until the user says so; without a model it offers the setup.
 */
const { ctx, task } = defineProps<{ ctx: PluginContext; task: Task }>();
const { t } = useI18n();
const busy = shallowRef<string>();
const result = ref<{ kind: 'summary' | 'improve'; text: string } | { kind: 'subtasks'; items: { name: string; pick: boolean }[] }>();
const error = shallowRef<string>();
const ready = computed(() => ctx.commands.list().find((c) => c.id === 'ai-assists.summarize')?.enabled ?? false);

async function ask(kind: 'summarize' | 'subtasks' | 'improve') {
  busy.value = kind;
  error.value = undefined;
  result.value = undefined;
  const r = await ctx.commands.execute<string | string[]>(`ai-assists.${kind === 'subtasks' ? 'suggestSubtasks' : kind}`, {
    taskId: task.id,
  });
  busy.value = undefined;
  if (!r.ok) {
    error.value = r.error.message;
    return;
  }
  result.value = Array.isArray(r.value)
    ? { kind: 'subtasks', items: r.value.map((name) => ({ name, pick: true })) }
    : { kind: kind === 'summarize' ? 'summary' : 'improve', text: r.value };
}
async function apply() {
  const r = result.value;
  if (!r) {
    return;
  }
  if (r.kind === 'subtasks') {
    for (const item of r.items.filter((i) => i.pick)) {
      await ctx.commands.execute('task.create', { name: item.name, parentId: task.id });
    }
  } else if (r.kind === 'summary') {
    await ctx.commands.execute('comment.add', {
      targetType: 'task',
      targetId: task.id,
      text: `**${t('ai-assists.summaryTitle')}**\n\n${r.text}`,
    });
  } else {
    await ctx.commands.execute('task.update', { id: task.id, notes: r.text });
  }
  result.value = undefined;
}
</script>

<template>
  <section class="rounded-box border border-primary/30 bg-primary/5 p-3" :aria-label="t('ai-assists.title')" data-testid="ai-section">
    <h3 class="mb-2 flex items-center gap-1.5 text-sm font-semibold">
      <OvIcon name="ai" class="text-primary" />{{ t('ai-assists.title') }}
    </h3>
    <div v-if="ready" class="flex flex-wrap gap-1">
      <OvButton size="xs" variant="ghost" :disabled="!!busy" @click="ask('summarize')">{{
        busy === 'summarize' ? t('ai-assists.thinking') : t('ai-assists.summarize')
      }}</OvButton>
      <OvButton size="xs" variant="ghost" :disabled="!!busy" @click="ask('subtasks')">{{
        busy === 'subtasks' ? t('ai-assists.thinking') : t('ai-assists.suggestSubtasks')
      }}</OvButton>
      <OvButton size="xs" variant="ghost" :disabled="!!busy" @click="ask('improve')">{{
        busy === 'improve' ? t('ai-assists.thinking') : t('ai-assists.improve')
      }}</OvButton>
    </div>
    <p v-else class="text-sm opacity-70">
      {{ t('ai-assists.notReady') }}
      <OvButton variant="bare" class="text-primary underline" @click="ctx.ui.navigate('/ai-assistant')">{{
        t('ai-assists.setUp')
      }}</OvButton>
    </p>
    <p v-if="error" class="mt-2 text-sm text-error">{{ error }}</p>
    <div v-if="result" class="mt-2 rounded-md bg-base-100 p-2 text-sm">
      <OvMarkdown v-if="result.kind !== 'subtasks'" :text="result.text" />
      <div v-else class="flex flex-col gap-1">
        <OvToggle v-for="item in result.items" :key="item.name" v-model="item.pick" :label="item.name" />
      </div>
      <div class="mt-2 flex gap-1">
        <OvButton size="xs" variant="primary" data-testid="ai-apply" @click="apply">{{ t(`ai-assists.apply.${result.kind}`) }}</OvButton>
        <OvButton size="xs" variant="ghost" @click="result = undefined">{{ t('ai-assists.discard') }}</OvButton>
      </div>
    </div>
  </section>
</template>
