<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Goal, PluginContext, StatusColor, Workspace } from '@/plugin-api';
import { OvButton, OvIcon, OvInput, OvMarkdown, OvSelect, OvTextarea } from '@/shared/ui';
import StatusChip from './StatusChip.vue';

/** Status updates of a goal, newest first, and the form that posts a new one (it also sets the goal's status). */
const { ctx, goal } = defineProps<{ ctx: PluginContext; goal: Goal }>();
const { t, locale } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const updates = computed(() =>
  Object.values(ws.value.statusUpdates)
    .filter((s) => s.target.type === 'goal' && s.target.id === goal.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
);
const STATUSES: StatusColor[] = ['on_track', 'at_risk', 'off_track', 'on_hold', 'achieved', 'partial', 'missed', 'dropped'];
const open = shallowRef(false);
const status = shallowRef<StatusColor>('on_track');
const title = shallowRef('');
const text = shallowRef('');
const when = (iso: string) => new Date(iso).toLocaleDateString(locale.value, { day: 'numeric', month: 'short', year: 'numeric' });

function start() {
  status.value = goal.status ?? 'on_track';
  title.value = '';
  text.value = '';
  open.value = true;
}
async function post() {
  if ((await ctx.commands.execute('goal.setStatus', { id: goal.id, status: status.value, title: title.value, text: text.value })).ok) {
    open.value = false;
  }
}
</script>

<template>
  <section class="flex flex-col gap-3" data-testid="goal-status">
    <header class="flex items-center justify-between">
      <h2 class="font-semibold">{{ t('goals.statusUpdates') }}</h2>
      <OvButton v-if="!open" size="sm" variant="ghost" data-testid="goal-update-status" @click="start"
        ><OvIcon name="megaphone" />{{ t('goals.updateStatus') }}</OvButton
      >
    </header>
    <form v-if="open" class="flex flex-col gap-2 rounded-box border border-base-300 p-4" @submit.prevent="post">
      <OvSelect
        v-model="status"
        size="sm"
        :label="t('goals.status')"
        :options="STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))"
      />
      <OvInput v-model="title" size="sm" :aria-label="t('goals.statusTitle')" :placeholder="t('goals.statusTitle')" />
      <OvTextarea v-model="text" :rows="4" :aria-label="t('goals.statusText')" :placeholder="t('goals.statusTextPlaceholder')" />
      <div class="flex justify-end gap-2">
        <OvButton size="sm" variant="ghost" @click="open = false">{{ t('common.cancel') }}</OvButton>
        <OvButton size="sm" variant="primary" type="submit">{{ t('goals.post') }}</OvButton>
      </div>
    </form>
    <p v-if="!updates.length" class="text-sm opacity-60">{{ t('goals.noStatusUpdates') }}</p>
    <article v-for="u in updates" :key="u.id" class="rounded-box border border-base-300 p-4">
      <header class="mb-2 flex flex-wrap items-center gap-2">
        <StatusChip :status="u.status" />
        <strong class="flex-1">{{ u.title }}</strong>
        <span class="text-xs opacity-60">{{ ws.users[u.authorId]?.name }} · {{ when(u.createdAt) }}</span>
      </header>
      <OvMarkdown v-if="u.text" :text="u.text" class="text-sm" />
    </article>
  </section>
</template>
