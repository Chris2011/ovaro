<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { newId, type CustomFieldType, type Form, type FormQuestion, type PluginContext, type Workspace } from '@/plugin-api';
import { OvButton, OvEmpty, OvIcon, OvIconButton, OvInput, OvSelect, OvTextarea, OvToggle } from '@/shared/ui';
import { optionsOf } from './submission';

/**
 * The form builder: name, description, open/closed, target section, default assignee and the questions – kind,
 * required, help, where the answer goes (a custom field or the description), options, branching and order.
 * Edits a draft; Save stores it with `form.update` (one undo step).
 */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
const route = useRoute();
const ws = computed(() => ctx.workspace.get() as Workspace);
const form = computed(() => ws.value.forms[String(route.params.id)]);
const draft = ref<Form>();
const saved = ref(true);

watch(
  () => form.value?.id,
  () => {
    draft.value = form.value ? (JSON.parse(JSON.stringify(form.value)) as Form) : undefined;
    saved.value = true;
  },
  { immediate: true },
);
watch(draft, () => (saved.value = false), { deep: true, flush: 'sync' });

const KINDS: FormQuestion['kind'][] = [
  'name',
  'description',
  'short-text',
  'long-text',
  'single-select',
  'multi-select',
  'date',
  'number',
  'email',
  'attachment',
];
const FIELD_TYPES: Partial<Record<FormQuestion['kind'], CustomFieldType[]>> = {
  'short-text': ['text', 'people'],
  'long-text': ['text'],
  email: ['text'],
  'single-select': ['enum', 'checkbox'],
  'multi-select': ['multi_enum'],
  date: ['date'],
  number: ['number', 'currency', 'percent'],
};
const kinds = computed(() => KINDS.map((k) => ({ value: k as string, label: t(`forms.kinds.${k}`) })));
const project = computed(() => (draft.value ? ws.value.projects[draft.value.projectId] : undefined));
const sections = computed(() => [
  { value: '', label: t('forms.firstSection') },
  ...(project.value?.sectionIds ?? []).map((id) => ({ value: id, label: ctx.i18n.t(ws.value.sections[id]?.name ?? '') })),
]);
const users = computed(() => [
  { value: '', label: t('forms.nobody') },
  ...Object.values(ws.value.users).map((u) => ({ value: u.id, label: u.name })),
]);

function targets(q: FormQuestion) {
  const types = FIELD_TYPES[q.kind] ?? [];
  const fields = (project.value?.customFieldIds ?? []).map((id) => ws.value.customFields[id]).filter((f) => !!f && types.includes(f.type));
  return [
    { value: '', label: t('forms.toDescription') },
    ...fields.map((f) => ({ value: f!.id, label: t('forms.toField', { field: f!.name }) })),
  ];
}
const isSelect = (q: FormQuestion) => q.kind === 'single-select' || q.kind === 'multi-select';
const fieldOptions = (q: FormQuestion) => !!q.fieldId && ['enum', 'multi_enum'].includes(ws.value.customFields[q.fieldId]?.type ?? '');
/** Questions a question may depend on: earlier select questions. */
const parents = (i: number) => [
  { value: '', label: t('forms.always') },
  ...draft
    .value!.questions.slice(0, i)
    .filter(isSelect)
    .map((q) => ({ value: q.id, label: q.label || t('forms.untitledQuestion') })),
];
const parentValues = (id: string) => {
  const q = draft.value!.questions.find((x) => x.id === id);
  return q ? optionsOf(ws.value, q).map((o) => ({ value: o, label: o })) : [];
};

function setKind(q: FormQuestion, kind: string) {
  q.kind = kind as FormQuestion['kind'];
  if (!targets(q).some((x) => x.value === q.fieldId)) {
    delete q.fieldId;
  }
  if (isSelect(q) && !q.options?.length) {
    q.options = [t('forms.option', { n: 1 }), t('forms.option', { n: 2 })];
  }
}
function setTarget(q: FormQuestion, fieldId: string) {
  q.fieldId = fieldId || undefined;
  if (fieldOptions(q)) {
    q.options = optionsOf(ws.value, q);
  }
}
function setParent(q: FormQuestion, id: string) {
  q.showIf = id ? { questionId: id, value: parentValues(id)[0]?.value ?? '' } : undefined;
}
function move(i: number, by: number) {
  const list = draft.value!.questions;
  const [q] = list.splice(i, 1);
  list.splice(i + by, 0, q!);
}
function remove(i: number) {
  const list = draft.value!.questions;
  const [q] = list.splice(i, 1);
  // questions that depended on it are shown always again
  list.filter((x) => x.showIf?.questionId === q!.id).forEach((x) => (x.showIf = undefined));
}
const add = () => draft.value!.questions.push({ id: newId(), label: '', kind: 'short-text', required: false });

async function save() {
  const d = draft.value!;
  const questions = d.questions.map((q) => (q.options ? { ...q, options: q.options.map((o) => o.trim()).filter(Boolean) } : q));
  const r = await ctx.commands.execute(
    'form.update',
    JSON.parse(JSON.stringify({ ...d, questions, sectionId: d.sectionId ?? '', assigneeId: d.assigneeId ?? '' })),
  );
  if (r.ok) {
    saved.value = true;
    ctx.ui.toast({ kind: 'success', text: 'forms.saved' });
  } else {
    ctx.ui.toast({ kind: 'error', text: r.error.message });
  }
}
</script>

<template>
  <section v-if="draft" class="mx-auto max-w-3xl px-6 py-8" data-testid="form-builder">
    <div class="mb-4 flex flex-wrap items-center gap-2">
      <OvButton variant="ghost" size="sm" to="/forms"><OvIcon name="back" />{{ t('forms.title') }}</OvButton>
      <span class="truncate text-sm opacity-60">{{ project?.name }}</span>
      <OvButton class="ml-auto" variant="ghost" size="sm" :to="`/forms/${draft.id}`"
        ><OvIcon name="external" />{{ t('forms.openForm') }}</OvButton
      >
      <OvButton variant="primary" size="sm" :disabled="saved" data-testid="form-save" @click="save">{{ t('forms.save') }}</OvButton>
    </div>
    <div class="flex flex-col gap-3 rounded-box border border-base-300 p-5">
      <OvInput
        v-model="draft.name"
        class="text-lg font-semibold"
        :aria-label="t('forms.formName')"
        :placeholder="t('forms.formName')"
        data-testid="form-name"
      />
      <OvTextarea
        v-model="draft.description"
        :rows="2"
        autogrow
        :aria-label="t('forms.formDescription')"
        :placeholder="t('forms.formDescription')"
      />
      <div class="flex flex-wrap items-center gap-4">
        <OvToggle v-model="draft.open" :label="t('forms.acceptsSubmissions')" />
        <label class="flex items-center gap-2 text-sm"
          >{{ t('forms.section')
          }}<OvSelect
            size="sm"
            :model-value="draft.sectionId ?? ''"
            :options="sections"
            :label="t('forms.section')"
            @update:model-value="(v) => (draft!.sectionId = v || undefined)"
        /></label>
        <label class="flex items-center gap-2 text-sm"
          >{{ t('forms.assignee')
          }}<OvSelect
            size="sm"
            :model-value="draft.assigneeId ?? ''"
            :options="users"
            :label="t('forms.assignee')"
            @update:model-value="(v) => (draft!.assigneeId = v || undefined)"
        /></label>
      </div>
    </div>

    <ol class="mt-4 flex flex-col gap-3">
      <li
        v-for="(q, i) in draft.questions"
        :key="q.id"
        class="flex flex-col gap-2 rounded-box border border-base-300 p-4"
        data-testid="form-question"
      >
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-sm font-semibold opacity-50">{{ i + 1 }}</span>
          <OvInput
            v-model="q.label"
            class="min-w-48 flex-1"
            size="sm"
            :aria-label="t('forms.question')"
            :placeholder="t('forms.question')"
          />
          <OvSelect size="sm" :model-value="q.kind" :options="kinds" :label="t('forms.kind')" @update:model-value="(v) => setKind(q, v)" />
          <OvToggle v-model="q.required" :label="t('forms.required')" />
          <OvIconButton size="xs" :label="t('forms.moveUp')" :disabled="i === 0" @click="move(i, -1)"
            ><OvIcon name="arrow-up"
          /></OvIconButton>
          <OvIconButton size="xs" :label="t('forms.moveDown')" :disabled="i === draft.questions.length - 1" @click="move(i, 1)"
            ><OvIcon name="arrow-down"
          /></OvIconButton>
          <OvIconButton size="xs" :label="t('forms.removeQuestion')" @click="remove(i)"><OvIcon name="delete" /></OvIconButton>
        </div>
        <OvInput
          :model-value="q.help ?? ''"
          size="sm"
          :aria-label="t('forms.help')"
          :placeholder="t('forms.help')"
          @update:model-value="(v) => (q.help = String(v) || undefined)"
        />
        <div class="flex flex-wrap items-center gap-2 text-sm">
          <template v-if="q.kind !== 'name' && q.kind !== 'description'">
            <span class="opacity-70">{{ t('forms.answerGoesTo') }}</span>
            <OvSelect
              size="sm"
              :model-value="q.fieldId ?? ''"
              :options="targets(q)"
              :label="t('forms.answerGoesTo')"
              @update:model-value="(v) => setTarget(q, v)"
            />
          </template>
          <span class="opacity-70">{{ t('forms.showIf') }}</span>
          <OvSelect
            size="sm"
            :model-value="q.showIf?.questionId ?? ''"
            :options="parents(i)"
            :label="t('forms.showIf')"
            @update:model-value="(v) => setParent(q, v)"
          />
          <template v-if="q.showIf">
            <span class="opacity-70">=</span>
            <OvSelect
              size="sm"
              :model-value="q.showIf.value"
              :options="parentValues(q.showIf.questionId)"
              :label="t('forms.showIfValue')"
              @update:model-value="(v) => (q.showIf!.value = v)"
            />
          </template>
        </div>
        <label v-if="isSelect(q) && !fieldOptions(q)" class="flex flex-col gap-1 text-sm">
          <span class="opacity-70">{{ t('forms.options') }}</span>
          <OvTextarea
            :model-value="(q.options ?? []).join('\n')"
            :rows="3"
            autogrow
            @update:model-value="(v) => (q.options = v.split('\n'))"
          />
        </label>
        <p v-else-if="isSelect(q)" class="text-xs opacity-60">{{ t('forms.optionsFromField') }}: {{ optionsOf(ws, q).join(', ') }}</p>
      </li>
    </ol>
    <OvButton class="mt-3" variant="outline" size="sm" data-testid="form-add-question" @click="add"
      ><OvIcon name="add" />{{ t('forms.addQuestion') }}</OvButton
    >
  </section>
  <OvEmpty v-else icon="form" :title="t('forms.notFound')" />
</template>
