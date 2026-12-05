<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext, Rule, Workspace } from '@/plugin-api';
import { OvBadge, OvIcon, OvIconButton, OvToggle } from '@/shared/ui';
import { builder } from './builder';

/** The rules of one project: on/off, what they do, how often they ran, their log; edit opens the builder. */
const { ctx, projectId } = defineProps<{ ctx: PluginContext; projectId: string }>();
const { t, locale } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const rules = computed(() => Object.values(ws.value.rules).filter((r) => r.projectId === projectId));
const openLog = shallowRef('');

const summary = (r: Rule) =>
  `${t(`rules.triggers.${r.trigger.type}`)} → ${r.actions.map((a) => t(`rules.actions.${a.type}`)).join(', ') || '–'}`;
const when = (at: string) => new Date(at).toLocaleString(locale.value, { dateStyle: 'short', timeStyle: 'short' });
const edit = (r: Rule) => Object.assign(builder, { projectId, ruleId: r.id, sectionId: '', preset: '', open: true });
</script>

<template>
  <ul class="flex flex-col divide-y divide-base-300 rounded-box border border-base-300" data-testid="rule-list">
    <li v-for="r in rules" :key="r.id" class="flex flex-col gap-1 px-4 py-3">
      <div class="flex flex-wrap items-center gap-3">
        <OvToggle
          :model-value="r.enabled"
          :label="t('rules.enabled')"
          @update:model-value="(v) => ctx.commands.execute('rule.toggle', { id: r.id, enabled: v })"
        />
        <div class="min-w-0 flex-1">
          <p class="truncate font-medium">{{ r.name }}</p>
          <p class="truncate text-sm opacity-60">{{ summary(r) }}</p>
        </div>
        <OvBadge :tone="r.log?.[0] && !r.log[0].ok ? 'error' : 'neutral'">{{ t('rules.runs', { n: r.runs }, r.runs) }}</OvBadge>
        <OvIconButton size="sm" :label="t('rules.log')" @click="openLog = openLog === r.id ? '' : r.id"
          ><OvIcon name="clock"
        /></OvIconButton>
        <OvIconButton size="sm" :label="t('rules.edit')" @click="edit(r)"><OvIcon name="edit" /></OvIconButton>
        <OvIconButton size="sm" :label="t('rules.delete')" @click="ctx.commands.execute('rule.delete', { id: r.id })"
          ><OvIcon name="delete"
        /></OvIconButton>
      </div>
      <ol v-if="openLog === r.id" class="ml-12 flex flex-col gap-0.5 text-xs opacity-80">
        <li v-if="!r.log?.length">{{ t('rules.noRuns') }}</li>
        <li v-for="(entry, i) in r.log" :key="i" class="flex gap-2">
          <OvIcon :name="entry.ok ? 'check' : 'close'" :size="12" :class="entry.ok ? 'text-success' : 'text-error'" />
          <span>{{ when(entry.at) }}</span>
          <span class="truncate">{{ entry.taskId ? (ws.tasks[entry.taskId]?.name ?? '') : '' }}</span>
          <span v-if="entry.message" class="text-error">{{ entry.message }}</span>
        </li>
      </ol>
    </li>
    <li v-if="!rules.length" class="px-4 py-3 text-sm opacity-60">{{ t('rules.empty') }}</li>
  </ul>
</template>
