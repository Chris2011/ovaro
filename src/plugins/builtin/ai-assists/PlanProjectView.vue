<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext } from '@/plugin-api';
import { OvButton, OvEmpty, OvIcon, OvInput, OvTextarea } from '@/shared/ui';
import type { ProjectPlan } from './prompts';

/** "Project from a brief": describe the project, the AI drafts sections and tasks, you edit names and create it. */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
const brief = shallowRef('');
const plan = ref<ProjectPlan>();
const busy = shallowRef(false);
const error = shallowRef<string>();

async function draft() {
  busy.value = true;
  error.value = undefined;
  const r = await ctx.commands.execute<ProjectPlan>('ai-assists.draftPlan', { brief: brief.value });
  busy.value = false;
  if (r.ok) {
    plan.value = JSON.parse(JSON.stringify(r.value)) as ProjectPlan;
  } else {
    error.value = r.error.message;
  }
}
async function create() {
  if (!plan.value) {
    return;
  }
  const r = await ctx.commands.execute<string>('ai-assists.createPlan', { plan: plan.value });
  if (r.ok) {
    await ctx.ui.navigate(`/projects/${r.value}`);
  }
}
</script>

<template>
  <section class="mx-auto max-w-3xl px-6 py-8">
    <h1 class="mb-1 flex items-center gap-2 font-display text-2xl">
      <OvIcon name="ai" :size="22" class="text-primary" />{{ t('ai-assists.plan.title') }}
    </h1>
    <p class="mb-4 text-sm opacity-70">{{ t('ai-assists.plan.intro') }}</p>
    <OvTextarea
      v-model="brief"
      :rows="5"
      :aria-label="t('ai-assists.plan.brief')"
      :placeholder="t('ai-assists.plan.placeholder')"
      data-testid="plan-brief"
    />
    <OvButton variant="primary" class="mt-2" :disabled="busy || !brief.trim()" data-testid="plan-draft" @click="draft">{{
      busy ? t('ai-assists.thinking') : t('ai-assists.plan.draft')
    }}</OvButton>
    <p v-if="error" class="mt-2 text-sm text-error">{{ error }}</p>
    <div v-if="plan" class="mt-6 flex flex-col gap-4">
      <OvInput v-model="plan.name" :aria-label="t('ai-assists.plan.name')" class="font-semibold" />
      <div v-for="(section, si) in plan.sections" :key="si" class="rounded-box border border-base-300 p-3">
        <OvInput v-model="section.name" size="sm" variant="plain" class="font-semibold" :aria-label="t('ai-assists.plan.section')" />
        <div v-for="(task, ti) in section.tasks" :key="ti" class="flex items-center gap-2">
          <OvIcon name="circle" :size="14" class="opacity-40" />
          <OvInput v-model="task.name" size="sm" variant="plain" :aria-label="t('ai-assists.plan.task')" />
          <span v-if="task.days" class="text-xs whitespace-nowrap opacity-60">+{{ task.days }} d</span>
        </div>
      </div>
      <OvButton variant="primary" data-testid="plan-create" @click="create">{{ t('ai-assists.plan.create') }}</OvButton>
    </div>
    <OvEmpty v-else-if="!busy" icon="rocket" :title="t('ai-assists.plan.emptyTitle')" :text="t('ai-assists.plan.emptyText')" />
  </section>
</template>
