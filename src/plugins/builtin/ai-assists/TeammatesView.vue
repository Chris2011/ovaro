<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext, Workspace } from '@/plugin-api';
import { OvAvatar, OvButton, OvEmpty, OvIcon, OvInput, OvTextarea } from '@/shared/ui';
import { TEAMMATE_PRESETS } from './teammates';

/**
 * AI teammates: helpers you assign tasks to like a colleague. Each has instructions (its job); when a task is assigned
 * to it, it works on it with the AI model and answers in the task's comments, then hands the task back.
 */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const teammates = computed(() => Object.values(ws.value.users).filter((u) => u.ai));
const name = shallowRef('');
const instructions = shallowRef('');

async function add(preset?: (typeof TEAMMATE_PRESETS)[number]) {
  const n = preset ? t(preset.name) : name.value.trim();
  const i = preset ? t(preset.instructions) : instructions.value.trim();
  if (!n || !i) {
    return;
  }
  await ctx.commands.execute('ai-assists.createTeammate', { name: n, instructions: i });
  name.value = '';
  instructions.value = '';
}
</script>

<template>
  <section class="mx-auto max-w-4xl px-6 py-8">
    <h1 class="mb-1 flex items-center gap-2 font-display text-2xl">
      <OvIcon name="bot" :size="22" class="text-primary" />{{ t('ai-assists.teammates.title') }}
    </h1>
    <p class="mb-6 text-sm opacity-70">{{ t('ai-assists.teammates.intro') }}</p>
    <ul v-if="teammates.length" class="mb-6 grid gap-3 sm:grid-cols-2">
      <li v-for="u in teammates" :key="u.id" class="flex gap-3 rounded-box border border-base-300 p-3">
        <OvAvatar :name="u.name" :color="u.color" size="lg" />
        <div class="min-w-0 flex-1">
          <p class="font-medium">{{ u.name }}</p>
          <p class="line-clamp-3 text-xs opacity-70">{{ u.ai?.instructions }}</p>
          <OvButton variant="bare" class="mt-1 text-xs text-error" @click="ctx.commands.execute('user.delete', { id: u.id })">{{
            t('ai-assists.teammates.remove')
          }}</OvButton>
        </div>
      </li>
    </ul>
    <OvEmpty v-else icon="bot" :title="t('ai-assists.teammates.emptyTitle')" :text="t('ai-assists.teammates.emptyText')" />
    <h2 class="mt-4 mb-2 font-semibold">{{ t('ai-assists.teammates.gallery') }}</h2>
    <div class="mb-6 grid gap-2 sm:grid-cols-2">
      <OvButton
        v-for="p in TEAMMATE_PRESETS"
        :key="p.id"
        variant="bare"
        class="rounded-box border border-base-300 p-3 text-left hover:border-primary"
        @click="add(p)"
      >
        <span class="block font-medium">{{ t(p.name) }}</span>
        <span class="block text-xs opacity-70">{{ t(p.instructions) }}</span>
      </OvButton>
    </div>
    <h2 class="mb-2 font-semibold">{{ t('ai-assists.teammates.custom') }}</h2>
    <div class="flex flex-col gap-2">
      <OvInput v-model="name" :placeholder="t('ai-assists.teammates.name')" :aria-label="t('ai-assists.teammates.name')" />
      <OvTextarea
        v-model="instructions"
        :rows="3"
        :placeholder="t('ai-assists.teammates.instructions')"
        :aria-label="t('ai-assists.teammates.instructions')"
      />
      <OvButton variant="primary" class="self-start" :disabled="!name.trim() || !instructions.trim()" @click="add()">{{
        t('ai-assists.teammates.add')
      }}</OvButton>
    </div>
  </section>
</template>
