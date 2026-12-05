<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext, Workspace } from '@/plugin-api';
import { OvButton, OvColorDot } from '@/shared/ui';
import StatusChip from './StatusChip.vue';

/** Home widget: the latest status update of each project, newest first. */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t, locale } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const LIMIT = 6;
const latest = computed(() =>
  Object.values(ws.value.projects)
    .filter((p) => p.kind === 'project' && !p.archived && p.statusId && ws.value.statusUpdates[p.statusId])
    .map((p) => ({ project: p, update: ws.value.statusUpdates[p.statusId!]! }))
    .sort((a, b) => b.update.createdAt.localeCompare(a.update.createdAt))
    .slice(0, LIMIT),
);
const date = (iso: string) => new Date(iso).toLocaleDateString(locale.value, { day: 'numeric', month: 'short' });
</script>

<template>
  <section class="rounded-box border border-base-300 p-5" :aria-label="t('status-updates.latest')">
    <h2 class="mb-3 font-semibold">{{ t('status-updates.latest') }}</h2>
    <p v-if="!latest.length" class="text-sm opacity-60">{{ t('status-updates.noneAnywhere') }}</p>
    <ul class="flex flex-col gap-1">
      <li v-for="{ project, update } in latest" :key="update.id">
        <OvButton variant="bare" :to="`/projects/${project.id}/overview`" class="flex items-center gap-3 rounded-lg p-2 hover:bg-base-200">
          <OvColorDot :color="project.color" size="md" />
          <span class="min-w-0 flex-1">
            <span class="block truncate text-sm font-medium">{{ project.name }}</span>
            <span class="block truncate text-xs opacity-70">{{ update.title }} · {{ date(update.createdAt) }}</span>
          </span>
          <StatusChip :status="update.status" />
        </OvButton>
      </li>
    </ul>
  </section>
</template>
