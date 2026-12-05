<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext, Project, Workspace } from '@/plugin-api';
import { OvAvatar, OvButton, OvIcon, OvMarkdown } from '@/shared/ui';
import SetStatusDialog from './SetStatusDialog.vue';
import StatusChip from './StatusChip.vue';

/** The "Status" block of the project Overview: the latest update in full, older ones below, and "Set status". */
const { ctx, project } = defineProps<{ ctx: PluginContext; project: Project }>();
const { t, locale } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const dialog = shallowRef(false);
const expanded = shallowRef<string>();
const updates = computed(() =>
  Object.values(ws.value.statusUpdates)
    .filter((s) => s.target.type === 'project' && s.target.id === project.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
);
const latest = computed(() => updates.value[0]);
const older = computed(() => updates.value.slice(1));
const date = (iso: string) => new Date(iso).toLocaleDateString(locale.value, { day: 'numeric', month: 'short', year: 'numeric' });
</script>

<template>
  <section :aria-label="t('status-updates.status')">
    <header class="mb-2 flex items-center gap-2">
      <h2 class="text-lg font-semibold">{{ t('status-updates.status') }}</h2>
      <OvButton variant="ghost" size="sm" class="ml-auto" data-testid="set-status" @click="dialog = true"
        ><OvIcon name="flag" />{{ t('status-updates.set') }}</OvButton
      >
    </header>
    <p v-if="!latest" class="text-sm opacity-60">{{ t('status-updates.none') }}</p>
    <article v-else class="rounded-box border border-base-300 p-4">
      <div class="flex flex-wrap items-center gap-2">
        <StatusChip :status="latest.status" />
        <h3 class="font-semibold">{{ latest.title }}</h3>
      </div>
      <p class="mt-1 flex items-center gap-1.5 text-xs opacity-60">
        <OvAvatar :name="ws.users[latest.authorId]?.name" :color="ws.users[latest.authorId]?.color" size="xs" />
        {{ ws.users[latest.authorId]?.name }} · {{ date(latest.createdAt) }}
      </p>
      <OvMarkdown :text="latest.text" class="mt-3 text-sm" />
    </article>
    <ul v-if="older.length" class="mt-3 flex flex-col gap-1" :aria-label="t('status-updates.history')">
      <li v-for="s in older" :key="s.id">
        <OvButton
          variant="bare"
          class="flex w-full items-center gap-2 rounded-md px-1 py-1 text-left text-sm hover:bg-base-200"
          :aria-expanded="expanded === s.id"
          @click="expanded = expanded === s.id ? undefined : s.id"
        >
          <StatusChip :status="s.status" />
          <span class="min-w-0 flex-1 truncate">{{ s.title }}</span>
          <span class="text-xs opacity-60">{{ date(s.createdAt) }}</span>
        </OvButton>
        <OvMarkdown v-if="expanded === s.id" :text="s.text" class="px-2 pb-2 text-sm" />
      </li>
    </ul>
    <SetStatusDialog v-model:open="dialog" :ctx="ctx" :project="project" />
  </section>
</template>
