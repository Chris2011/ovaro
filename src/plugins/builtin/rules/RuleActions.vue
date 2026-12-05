<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext, Workspace } from '@/plugin-api';
import { OvIcon, OvIconButton, OvSelect } from '@/shared/ui';
import { ACTION_DEFAULTS, makeItem, type Item } from './builder';
import { ACTION_TYPES, MAX_ACTIONS } from './engine';
import ItemFields from './ItemFields.vue';

/** One list of rule actions ("Do this" or "Otherwise") with their fields, remove, and "Add action" up to the limit. */
const {
  ctx,
  projectId,
  title,
  testId = 'rule-action',
} = defineProps<{ ctx: PluginContext; projectId: string; title: string; testId?: string }>();
const actions = defineModel<Item[]>({ required: true });
const { t } = useI18n();
const options = computed(() => [
  { value: '', label: t('rules.addAction') },
  ...ACTION_TYPES.map((type) => ({ value: type as string, label: t(`rules.actions.${type}`) })),
]);
const add = (type: string) =>
  type &&
  actions.value.length < MAX_ACTIONS &&
  actions.value.push(makeItem(ACTION_DEFAULTS, type, ctx.workspace.get() as Workspace, projectId));
</script>

<template>
  <section class="flex flex-col gap-2">
    <h3 class="text-xs font-semibold tracking-wide uppercase opacity-60">{{ title }} · {{ actions.length }}/{{ MAX_ACTIONS }}</h3>
    <div v-for="(a, i) in actions" :key="i" class="flex items-start gap-2 rounded-box border border-base-300 p-3" :data-testid="testId">
      <div class="flex flex-1 flex-col gap-2">
        <span class="text-sm font-medium">{{ t(`rules.actions.${a.type}`) }}</span>
        <ItemFields :ctx="ctx" :project-id="projectId" :item="a" role="action" />
      </div>
      <OvIconButton size="xs" :label="t('rules.remove')" @click="actions.splice(i, 1)"><OvIcon name="close" /></OvIconButton>
    </div>
    <OvSelect
      v-if="actions.length < MAX_ACTIONS"
      :key="actions.length"
      class="self-start"
      size="sm"
      model-value=""
      :options="options"
      :label="t('rules.addAction')"
      :data-testid="`${testId}-add`"
      @update:model-value="add"
    />
  </section>
</template>
