<script setup lang="ts">
import { computed, reactive, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { COLORS, type Color, type CustomField, type PluginContext, type Workspace } from '@/plugin-api';
import { OvButton, OvColorDot, OvDialog, OvIcon, OvIconButton, OvInput, OvSelect, OvTextarea, OvToggle } from '@/shared/ui';
import type { FieldInput } from './index';

/** Creates or edits a custom field: name, type, description, options with colours, precision, currency, formula. */
const open = defineModel<boolean>('open', { required: true });
const { ctx, fieldId } = defineProps<{ ctx: PluginContext; fieldId: string }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);

const TYPES: CustomField['type'][] = [
  'text',
  'number',
  'enum',
  'multi_enum',
  'date',
  'people',
  'formula',
  'currency',
  'percent',
  'checkbox',
];
const types = computed(() => TYPES.map((x) => ({ value: x as string, label: t(`templates.types.${x}`) })));
const colors = computed(() => COLORS.map((c) => ({ value: c as string, label: t(`templates.colors.${c}`) })));
const draft = reactive<Required<Omit<FieldInput, 'id'>>>({
  name: '',
  type: 'text',
  description: '',
  options: [],
  precision: 0,
  currency: 'EUR',
  formula: '',
});
const hasOptions = computed(() => draft.type === 'enum' || draft.type === 'multi_enum');
const numeric = computed(() => ['number', 'currency', 'percent', 'formula'].includes(draft.type));

watch(open, (v) => {
  if (!v) {
    return;
  }
  const f = ws.value.customFields[fieldId];
  Object.assign(draft, {
    name: f?.name ?? '',
    type: f?.type ?? 'text',
    description: f?.description ?? '',
    options: f ? f.options.map((o) => ({ ...o })) : [],
    precision: f?.precision ?? 0,
    currency: f?.currency ?? 'EUR',
    formula: f?.formula ?? '',
  });
});

// Formula syntax is code, not text: it stays the same in every language.
const FUNCTIONS = [
  ['sum', 'sum({Field})'],
  ['avg', 'avg({Field})'],
  ['count', 'count()'],
  ['done', 'done()'],
  ['progress', 'progress()'],
] as const;
const addOption = () =>
  draft.options.push({ name: '', color: COLORS[(draft.options.length + 1) % COLORS.length] ?? 'blue', enabled: true });

async function save() {
  const options = hasOptions.value ? draft.options.filter((o) => o.name.trim()).map((o) => ({ ...o, name: o.name.trim() })) : undefined;
  const r = await ctx.commands.execute('templates.saveField', {
    ...(fieldId ? { id: fieldId } : {}),
    name: draft.name,
    type: draft.type,
    description: draft.description,
    options,
    precision: numeric.value ? Number(draft.precision) || 0 : undefined,
    currency: draft.type === 'currency' ? draft.currency : undefined,
    formula: draft.type === 'formula' ? draft.formula : undefined,
  });
  if (r.ok) {
    open.value = false;
  } else {
    ctx.ui.toast({ kind: 'error', text: r.error.message });
  }
}
</script>

<template>
  <OvDialog v-model:open="open" :label="t('templates.fieldDialog')" :close-label="t('templates.cancel')">
    <form class="flex max-h-[85vh] flex-col gap-3 overflow-y-auto p-5" data-testid="field-dialog" @submit.prevent="save">
      <h2 class="font-semibold">{{ fieldId ? t('templates.editField') : t('templates.newField') }}</h2>
      <label class="flex flex-col gap-1 text-sm"
        >{{ t('templates.fieldName') }}<OvInput v-model="draft.name" required data-testid="field-name"
      /></label>
      <label class="flex flex-col gap-1 text-sm">
        {{ t('templates.fieldType') }}
        <OvSelect
          :model-value="draft.type"
          class="w-full"
          :options="types"
          :label="t('templates.fieldType')"
          :disabled="!!fieldId"
          @update:model-value="(v) => (draft.type = v as CustomField['type'])"
        />
      </label>
      <label class="flex flex-col gap-1 text-sm"
        >{{ t('templates.fieldDescription') }}<OvTextarea v-model="draft.description" :rows="2" autogrow
      /></label>

      <section v-if="hasOptions" class="flex flex-col gap-2">
        <h3 class="text-sm font-medium">{{ t('templates.options') }}</h3>
        <div v-for="(o, i) in draft.options" :key="o.id ?? i" class="flex items-center gap-2">
          <OvColorDot :color="o.color" size="md" />
          <OvInput
            v-model="o.name"
            size="sm"
            class="flex-1"
            :aria-label="t('templates.optionName')"
            :placeholder="t('templates.optionName')"
          />
          <OvSelect
            size="sm"
            :model-value="o.color"
            :options="colors"
            :label="t('templates.optionColor')"
            @update:model-value="(v) => (o.color = v as Color)"
          />
          <OvToggle
            v-if="o.id"
            :model-value="o.enabled !== false"
            :label="t('templates.optionEnabled')"
            @update:model-value="(v) => (o.enabled = v)"
          />
          <OvIconButton size="xs" :label="t('templates.removeOption')" @click="draft.options.splice(i, 1)"
            ><OvIcon name="close"
          /></OvIconButton>
        </div>
        <OvButton variant="ghost" size="sm" class="self-start" @click="addOption"
          ><OvIcon name="add" />{{ t('templates.addOption') }}</OvButton
        >
      </section>

      <div v-if="numeric || draft.type === 'currency'" class="flex flex-wrap gap-3">
        <label v-if="numeric" class="flex flex-col gap-1 text-sm"
          >{{ t('templates.precision') }}<OvInput v-model="draft.precision" type="number" min="0" max="6" class="max-w-24"
        /></label>
        <label v-if="draft.type === 'currency'" class="flex flex-col gap-1 text-sm"
          >{{ t('templates.currency') }}<OvInput v-model="draft.currency" class="max-w-24" maxlength="3"
        /></label>
      </div>

      <label v-if="draft.type === 'formula'" class="flex flex-col gap-1 text-sm">
        {{ t('templates.formula') }}
        <OvTextarea v-model="draft.formula" :rows="2" class="font-mono" :placeholder="'{Cost} * {Hours}'" />
        <span class="text-xs opacity-70">{{ t('templates.formulaHelp') }}</span>
        <ul class="text-xs opacity-70">
          <li v-for="[fn, syntax] in FUNCTIONS" :key="fn">
            <code>{{ syntax }}</code> – {{ t(`templates.functions.${fn}`) }}
          </li>
        </ul>
      </label>

      <div class="flex justify-end gap-2">
        <OvButton variant="ghost" @click="open = false">{{ t('templates.cancel') }}</OvButton>
        <OvButton variant="primary" type="submit" data-testid="field-save">{{ t('templates.save') }}</OvButton>
      </div>
    </form>
  </OvDialog>
</template>
