<script setup lang="ts">
import { computed, reactive, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext, Workspace } from '@/plugin-api';
import { OvButton, OvDialog, OvIcon, OvIconButton, OvInput, OvSelect } from '@/shared/ui';
import { ACTION_DEFAULTS, CONDITION_DEFAULTS, TRIGGER_DEFAULTS, builder, makeItem, type Item } from './builder';
import { CONDITION_TYPES, TRIGGER_TYPES } from './engine';
import ItemFields from './ItemFields.vue';
import RuleActions from './RuleActions.vue';
import { PRESETS } from './presets';

/**
 * The rule builder: "When" (trigger and its parameter), "Check if" (conditions), "Do this" (up to 20 actions),
 * "Otherwise" (actions when a condition fails – shown once there are conditions) and a name. New rules can start from the gallery. Opened through `builder` (lists, `rules.openBuilder`).
 */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const project = computed(() => ws.value.projects[builder.projectId]);
const editing = computed(() => (builder.ruleId ? ws.value.rules[builder.ruleId] : undefined));

const draft = reactive({
  name: '',
  trigger: { type: 'task-added' } as Item,
  conditions: [] as Item[],
  actions: [] as Item[],
  elseActions: [] as Item[],
});
const error = shallowRef('');
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** Stored items may lack optional parameters (e.g. made through the API): fill them in, so they can be edited. */
const complete = (defaults: typeof TRIGGER_DEFAULTS, item: Item): Item => ({
  ...makeItem(defaults, item.type, ws.value, builder.projectId),
  ...item,
});

function load(source: { name: string; trigger: unknown; conditions: unknown[]; actions: unknown[]; elseActions?: unknown[] }) {
  Object.assign(draft, {
    name: source.name,
    trigger: complete(TRIGGER_DEFAULTS, clone(source.trigger as Item)),
    conditions: clone(source.conditions as Item[]),
    actions: clone(source.actions as Item[]).map((a) => complete(ACTION_DEFAULTS, a)),
    elseActions: clone((source.elseActions ?? []) as Item[]).map((a) => complete(ACTION_DEFAULTS, a)),
  });
}

watch(
  () => builder.open,
  (open) => {
    if (!open) {
      return;
    }
    error.value = '';
    const preset = PRESETS.find((p) => p.id === builder.preset);
    if (editing.value) {
      load(editing.value);
    } else if (preset) {
      load(preset.build(ws.value, builder.projectId, ctx.i18n.t));
    } else {
      const trigger = makeItem(
        TRIGGER_DEFAULTS,
        builder.sectionId ? 'task-moved' : 'task-added',
        ws.value,
        builder.projectId,
        builder.sectionId,
      );
      load({ name: '', trigger, conditions: [], actions: [] });
    }
  },
  { immediate: true },
);

const label = (group: string, type: string) => t(`rules.${group}.${type}`);
const triggerOptions = TRIGGER_TYPES.map((type) => ({ value: type as string, label: label('triggers', type) }));
const conditionOptions = computed(() => [
  { value: '', label: t('rules.addCondition') },
  ...CONDITION_TYPES.map((type) => ({ value: type as string, label: label('conditions', type) })),
]);

const setTrigger = (type: string) => (draft.trigger = makeItem(TRIGGER_DEFAULTS, type, ws.value, builder.projectId, builder.sectionId));
const addCondition = (type: string) => type && draft.conditions.push(makeItem(CONDITION_DEFAULTS, type, ws.value, builder.projectId));

async function save() {
  if (!draft.actions.length) {
    error.value = t('rules.needAction');
    return;
  }
  const tidy = (list: Item[]) => list.map((a) => (Array.isArray(a.names) ? { ...a, names: a.names.filter((n) => String(n).trim()) } : a));
  const body = {
    name: draft.name,
    trigger: draft.trigger,
    conditions: draft.conditions,
    actions: tidy(draft.actions),
    // "otherwise" only makes sense with conditions
    elseActions: draft.conditions.length ? tidy(draft.elseActions) : [],
  };
  const result = editing.value
    ? await ctx.commands.execute('rule.update', { id: editing.value.id, ...clone(body) })
    : await ctx.commands.execute('rule.create', { projectId: builder.projectId, ...clone(body) });
  if (!result.ok) {
    error.value = result.error.message;
    return;
  }
  builder.open = false;
}
</script>

<template>
  <OvDialog v-model:open="builder.open" :label="t('rules.builder')" :close-label="t('rules.cancel')">
    <form v-if="builder.open" class="flex max-h-[85vh] flex-col" data-testid="rule-builder" @submit.prevent="save">
      <header class="flex items-center gap-2 border-b border-base-300 px-5 py-3">
        <OvIcon name="rules" class="text-primary" />
        <h2 class="font-semibold">{{ editing ? t('rules.editRule') : t('rules.newRule') }}</h2>
        <span class="truncate text-sm opacity-60">{{ project?.name }}</span>
        <OvIconButton class="ml-auto" size="sm" :label="t('rules.cancel')" @click="builder.open = false"
          ><OvIcon name="close"
        /></OvIconButton>
      </header>
      <div class="flex flex-col gap-5 overflow-y-auto px-5 py-4">
        <label class="flex flex-col gap-1 text-sm">
          <span class="font-medium">{{ t('rules.ruleName') }}</span>
          <OvInput v-model="draft.name" :placeholder="label('triggers', draft.trigger.type)" data-testid="rule-name" />
        </label>

        <section class="flex flex-col gap-2">
          <h3 class="text-xs font-semibold tracking-wide uppercase opacity-60">{{ t('rules.when') }}</h3>
          <div class="flex flex-col gap-2 rounded-box border border-base-300 p-3">
            <OvSelect
              :model-value="draft.trigger.type"
              :options="triggerOptions"
              :label="t('rules.when')"
              @update:model-value="setTrigger"
            />
            <ItemFields :ctx="ctx" :project-id="builder.projectId" :item="draft.trigger" role="trigger" />
          </div>
        </section>

        <section class="flex flex-col gap-2">
          <h3 class="text-xs font-semibold tracking-wide uppercase opacity-60">{{ t('rules.checkIf') }}</h3>
          <div v-for="(c, i) in draft.conditions" :key="i" class="flex items-start gap-2 rounded-box border border-base-300 p-3">
            <div class="flex flex-1 flex-col gap-2">
              <span class="text-sm font-medium">{{ label('conditions', c.type) }}</span>
              <ItemFields :ctx="ctx" :project-id="builder.projectId" :item="c" role="condition" />
            </div>
            <OvIconButton size="xs" :label="t('rules.remove')" @click="draft.conditions.splice(i, 1)"><OvIcon name="close" /></OvIconButton>
          </div>
          <OvSelect
            :key="draft.conditions.length"
            class="self-start"
            size="sm"
            model-value=""
            :options="conditionOptions"
            :label="t('rules.addCondition')"
            @update:model-value="addCondition"
          />
        </section>

        <RuleActions v-model="draft.actions" :ctx="ctx" :project-id="builder.projectId" :title="t('rules.doThis')" />
        <RuleActions
          v-if="draft.conditions.length"
          v-model="draft.elseActions"
          :ctx="ctx"
          :project-id="builder.projectId"
          :title="t('rules.otherwise')"
          test-id="rule-else-action"
        />
        <p v-if="error" class="text-sm text-error" role="alert">{{ error }}</p>
      </div>
      <footer class="flex justify-end gap-2 border-t border-base-300 px-5 py-3">
        <OvButton variant="ghost" @click="builder.open = false">{{ t('rules.cancel') }}</OvButton>
        <OvButton variant="primary" type="submit" data-testid="rule-save">{{ t('rules.save') }}</OvButton>
      </footer>
    </form>
  </OvDialog>
</template>
