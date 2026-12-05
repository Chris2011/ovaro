<script setup lang="ts">
import { computed, shallowRef, type ShallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext, Workspace } from '@/plugin-api';
import { OvAvatar, OvButton, OvChip, OvIcon, OvInput, OvPageHeader } from '@/shared/ui';
import type { Link } from './client';

/** Team sync: the state of the open workspace, upload it (admin token) and hand out invites, or join with a code. */
const { ctx, state } = defineProps<{
  ctx: PluginContext;
  state: ShallowRef<{ link?: Link; online: 'online' | 'offline' | 'off'; invites?: Record<string, string> }>;
}>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const url = shallowRef('http://localhost:8787');
const admin = shallowRef('');
const code = shallowRef('');
const error = shallowRef('');
const run = async (id: string, params?: unknown) => {
  error.value = '';
  const r = await ctx.commands.execute(id, params);
  if (!r.ok) {
    error.value = r.error.message;
  }
  return r;
};
const people = computed(() => Object.values(ws.value.users));
const COLORS = { online: 'green', offline: 'orange', off: 'cool-gray' } as const;
const copy = (text: string) => void navigator.clipboard?.writeText(text);
</script>

<template>
  <section class="mx-auto max-w-3xl px-6 py-8" data-testid="team-sync">
    <OvPageHeader :title="t('team-sync.name')" :subtitle="t('team-sync.intro')" />

    <div class="mb-6 flex flex-wrap items-center gap-2 rounded-box bg-base-200 p-4 text-sm">
      <OvChip :color="COLORS[state.value.online]" data-testid="team-sync-state">{{ t(`team-sync.state.${state.value.online}`) }}</OvChip>
      <template v-if="state.value.link">
        <span class="opacity-70">{{ state.value.link.url }}</span>
        <span v-if="state.value.link.pending.length" class="opacity-70">{{
          t('team-sync.pending', { n: state.value.link.pending.length })
        }}</span>
        <OvButton size="xs" variant="ghost" class="ml-auto" @click="run('team-sync.leave')">{{ t('team-sync.leave') }}</OvButton>
      </template>
    </div>

    <template v-if="!state.value.link">
      <section class="mb-6 rounded-box border border-base-300 p-4">
        <h2 class="mb-1 font-semibold">{{ t('team-sync.uploadTitle') }}</h2>
        <p class="mb-3 text-sm opacity-70">{{ t('team-sync.uploadHint') }}</p>
        <form class="flex flex-wrap gap-2" @submit.prevent="run('team-sync.upload', { url, adminToken: admin })">
          <OvInput v-model="url" class="max-w-64" :aria-label="t('team-sync.url')" :placeholder="t('team-sync.url')" />
          <OvInput
            v-model="admin"
            type="password"
            autocomplete="off"
            class="max-w-64"
            :aria-label="t('team-sync.adminToken')"
            :placeholder="t('team-sync.adminToken')"
          />
          <OvButton variant="primary" :disabled="!url || !admin" @click="run('team-sync.upload', { url, adminToken: admin })">
            <OvIcon name="upload" />{{ t('team-sync.upload') }}
          </OvButton>
        </form>
      </section>
      <section class="rounded-box border border-base-300 p-4">
        <h2 class="mb-1 font-semibold">{{ t('team-sync.joinTitle') }}</h2>
        <p class="mb-3 text-sm opacity-70">{{ t('team-sync.joinHint') }}</p>
        <form class="flex flex-wrap gap-2" @submit.prevent="run('team-sync.join', { code })">
          <OvInput v-model="code" class="max-w-md" :aria-label="t('team-sync.code')" :placeholder="t('team-sync.code')" />
          <OvButton variant="primary" :disabled="!code" @click="run('team-sync.join', { code })">{{ t('team-sync.join') }}</OvButton>
        </form>
      </section>
    </template>

    <section v-else class="rounded-box border border-base-300 p-4">
      <h2 class="mb-1 font-semibold">{{ t('team-sync.inviteTitle') }}</h2>
      <p class="mb-3 text-sm opacity-70">{{ t('team-sync.inviteHint') }}</p>
      <ul class="flex flex-col gap-2">
        <li v-for="u in people" :key="u.id" class="flex flex-wrap items-center gap-2">
          <OvAvatar :name="u.name" :color="u.color" size="sm" />
          <span class="min-w-0 flex-1 truncate text-sm"
            >{{ u.name }}<template v-if="u.id === ws.meId"> ({{ t('team-sync.me') }})</template></span
          >
          <template v-if="u.id !== ws.meId">
            <OvButton v-if="state.value.invites?.[u.id]" size="xs" @click="copy(state.value.invites[u.id]!)"
              ><OvIcon name="copy" />{{ t('team-sync.copyCode') }}</OvButton
            >
            <OvButton v-else size="xs" variant="ghost" @click="run('team-sync.invite', { userId: u.id })">{{
              t('team-sync.newCode')
            }}</OvButton>
          </template>
        </li>
      </ul>
    </section>
    <p v-if="error" role="alert" class="mt-4 text-sm text-error">{{ error }}</p>
    <p class="mt-6 flex items-start gap-1.5 text-xs opacity-60">
      <OvIcon name="lock" :size="13" class="mt-0.5" />{{ t('team-sync.privacy') }}
    </p>
  </section>
</template>
