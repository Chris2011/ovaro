<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { CustomField, PluginContext, Workspace } from '@/plugin-api';
import { OvChip, OvInput, OvSelect, OvTextarea, OvToggle, type SelectOption } from '@/shared/ui';
import type { Item } from './builder';
import { ROUND_ROBIN } from './engine';

/**
 * The parameters of one trigger, condition or action, by key: a section, a person, a field and its value, a tag, a
 * number of days, a text … Edits `item` in place; an empty string means "any" (triggers) or "none".
 */
const { ctx, projectId, item, role } = defineProps<{
  ctx: PluginContext;
  projectId: string;
  item: Item;
  role: 'trigger' | 'condition' | 'action';
}>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);

const keys = computed(() => Object.keys(item).filter((k) => k !== 'type'));
const any = computed<SelectOption<string>[]>(() => (role === 'trigger' ? [{ value: '', label: t('rules.any') }] : []));
const sections = computed(() => {
  const p = ws.value.projects[(item.type === 'add-to-project' ? String(item.projectId ?? '') : '') || projectId];
  const list = (p?.sectionIds ?? []).map((id) => ({ value: id, label: ctx.i18n.t(ws.value.sections[id]?.name ?? '') }));
  return item.type === 'task-added' || item.type === 'add-to-project'
    ? [{ value: '', label: t(item.type === 'task-added' ? 'rules.any' : 'rules.firstSection') }, ...list]
    : list;
});
const users = computed(() => Object.values(ws.value.users).map((u) => ({ value: u.id, label: u.name })));
const assignees = computed(() => [
  ...(item.type === 'set-assignee' ? [{ value: ROUND_ROBIN, label: t('rules.roundRobin') }] : []),
  { value: '', label: t('rules.nobody') },
  ...users.value,
]);
const fields = computed(() =>
  (ws.value.projects[projectId]?.customFieldIds ?? [])
    .map((id) => ws.value.customFields[id])
    .filter((f): f is CustomField => !!f && f.type !== 'formula')
    .map((f) => ({ value: f.id, label: f.name })),
);
const field = computed(() => ws.value.customFields[String(item.fieldId ?? '')]);
const options = computed(() => (field.value?.options ?? []).map((o) => ({ value: o.id, label: o.name })));
const tags = computed(() => [...any.value, ...Object.values(ws.value.tags).map((x) => ({ value: x.id, label: x.name }))]);
const forms = computed(() => [
  { value: '', label: t('rules.any') },
  ...Object.values(ws.value.forms)
    .filter((f) => f.projectId === projectId)
    .map((f) => ({ value: f.id, label: f.name })),
]);
const templates = computed(() =>
  Object.values(ws.value.templates)
    .filter((x) => x.kind === 'task')
    .map((x) => ({ value: x.id, label: x.name })),
);
const projects = computed(() =>
  Object.values(ws.value.projects)
    .filter((p) => p.kind === 'project' && !p.archived && p.id !== projectId)
    .map((p) => ({ value: p.id, label: p.name })),
);
const statuses = computed(() => [
  { value: '', label: t('rules.any') },
  ...['approved', 'rejected', 'changes_requested', 'pending'].map((s) => ({ value: s, label: t(`rules.approval.${s}`) })),
]);
const every = computed(() => ['day', 'week', 'month'].map((v) => ({ value: v, label: t(`rules.every.${v}`) })));
const dueIs = computed(() => ['set', 'unset', 'overdue'].map((v) => ({ value: v, label: t(`rules.dueIs.${v}`) })));

const str = (key: string) => String(item[key] ?? '');
const set = (key: string, value: unknown) => (item[key] = value);
const followers = computed(() => (item.userIds as string[] | undefined) ?? []);
const fieldValue = computed(() => {
  const v = item.value;
  return Array.isArray(v) ? String(v[0] ?? '') : v == null ? '' : String(v);
});
function setFieldValue(v: string | number | boolean) {
  const type = field.value?.type;
  item.value = v === '' ? null : type === 'multi_enum' || type === 'people' ? [String(v)] : v;
}
function selectField(id: string) {
  item.fieldId = id;
  if ('value' in item) {
    item.value = null;
  }
  if ('optionId' in item) {
    item.optionId = '';
  }
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <template v-for="key in keys" :key="key">
      <OvSelect
        v-if="key === 'sectionId'"
        size="sm"
        :model-value="str(key)"
        :options="sections"
        :label="t('rules.params.sectionId')"
        @update:model-value="(v) => set(key, v)"
      />
      <OvSelect
        v-else-if="key === 'userId'"
        size="sm"
        :model-value="str(key)"
        :options="assignees"
        :label="t('rules.params.userId')"
        @update:model-value="(v) => set(key, v || null)"
      />
      <span v-else-if="key === 'userIds'" class="flex flex-wrap items-center gap-1">
        <OvChip
          v-for="id in followers"
          :key="id"
          :remove-label="t('rules.remove')"
          @remove="
            set(
              key,
              followers.filter((x) => x !== id),
            )
          "
          >{{ ws.users[id]?.name ?? id }}</OvChip
        >
        <OvSelect
          :key="followers.length"
          size="sm"
          model-value=""
          :options="[{ value: '', label: t('rules.addPerson') }, ...users.filter((u) => !followers.includes(u.value))]"
          :label="t('rules.addPerson')"
          @update:model-value="(v) => v && set(key, [...followers, v])"
        />
      </span>
      <OvSelect
        v-else-if="key === 'fieldId'"
        size="sm"
        :model-value="str(key)"
        :options="fields"
        :label="t('rules.params.fieldId')"
        @update:model-value="selectField"
      />
      <OvSelect
        v-else-if="key === 'optionId'"
        size="sm"
        :model-value="str(key)"
        :options="[{ value: '', label: t('rules.anyValue') }, ...options]"
        :label="t('rules.params.optionId')"
        @update:model-value="(v) => set(key, v)"
      />
      <template v-else-if="key === 'value' && (item.type === 'field-is' || item.type === 'set-field')">
        <OvSelect
          v-if="field && ['enum', 'multi_enum'].includes(field.type)"
          size="sm"
          :model-value="fieldValue"
          :options="[{ value: '', label: t('rules.nothing') }, ...options]"
          :label="t('rules.params.value')"
          @update:model-value="setFieldValue"
        />
        <OvSelect
          v-else-if="field?.type === 'people'"
          size="sm"
          :model-value="fieldValue"
          :options="[{ value: '', label: t('rules.nobody') }, ...users]"
          :label="t('rules.params.value')"
          @update:model-value="setFieldValue"
        />
        <OvToggle
          v-else-if="field?.type === 'checkbox'"
          :model-value="item.value === true"
          :label="t('rules.params.checked')"
          @update:model-value="(v) => set(key, v || null)"
        />
        <OvInput
          v-else-if="field"
          class="max-w-48"
          size="sm"
          :type="['number', 'currency', 'percent'].includes(field.type) ? 'number' : field.type === 'date' ? 'date' : 'text'"
          :model-value="fieldValue"
          :aria-label="t('rules.params.value')"
          @update:model-value="(v) => setFieldValue(v ?? '')"
        />
      </template>
      <OvSelect
        v-else-if="key === 'value' && item.type === 'due-is'"
        size="sm"
        :model-value="str(key)"
        :options="dueIs"
        :label="t('rules.params.value')"
        @update:model-value="(v) => set(key, v)"
      />
      <OvToggle
        v-else-if="key === 'value'"
        :model-value="item.value === true"
        :label="t(`rules.params.${item.type}`)"
        @update:model-value="(v) => set(key, v)"
      />
      <OvSelect
        v-else-if="key === 'tagId'"
        size="sm"
        :model-value="str(key)"
        :options="tags"
        :label="t('rules.params.tagId')"
        @update:model-value="(v) => set(key, v)"
      />
      <OvSelect
        v-else-if="key === 'formId'"
        size="sm"
        :model-value="str(key)"
        :options="forms"
        :label="t('rules.params.formId')"
        @update:model-value="(v) => set(key, v)"
      />
      <OvSelect
        v-else-if="key === 'templateId'"
        size="sm"
        :model-value="str(key)"
        :options="templates"
        :label="t('rules.params.templateId')"
        @update:model-value="(v) => set(key, v)"
      />
      <OvSelect
        v-else-if="key === 'projectId'"
        size="sm"
        :model-value="str(key)"
        :options="projects"
        :label="t('rules.params.projectId')"
        @update:model-value="(v) => (set(key, v), set('sectionId', ''))"
      />
      <OvSelect
        v-else-if="key === 'status'"
        size="sm"
        :model-value="str(key)"
        :options="statuses"
        :label="t('rules.params.status')"
        @update:model-value="(v) => set(key, v)"
      />
      <OvSelect
        v-else-if="key === 'every'"
        size="sm"
        :model-value="str(key)"
        :options="every"
        :label="t('rules.params.every')"
        @update:model-value="(v) => set(key, v)"
      />
      <OvInput
        v-else-if="key === 'at'"
        class="max-w-32"
        size="sm"
        type="time"
        :model-value="str(key)"
        :aria-label="t('rules.params.at')"
        @update:model-value="(v) => set(key, v)"
      />
      <label v-else-if="key === 'days' || key === 'daysFromNow'" class="flex items-center gap-1 text-sm">
        <OvInput
          class="max-w-20"
          size="sm"
          type="number"
          :model-value="item[key] == null ? '' : Number(item[key])"
          :aria-label="t(`rules.params.${key}`)"
          @update:model-value="(v) => set(key, v === '' ? null : Number(v))"
        />
        {{ t('rules.params.daysUnit') }}
      </label>
      <OvTextarea
        v-else-if="key === 'names'"
        class="w-full"
        :model-value="((item.names as string[] | undefined) ?? []).join('\n')"
        :rows="3"
        :aria-label="t('rules.params.names')"
        :placeholder="t('rules.params.names')"
        @update:model-value="(v) => set(key, v.split('\n'))"
      />
      <OvTextarea
        v-else-if="key === 'text' || key === 'prompt'"
        class="w-full"
        :model-value="str(key)"
        :rows="2"
        :aria-label="t(`rules.params.${key}`)"
        :placeholder="t(`rules.params.${key}`)"
        @update:model-value="(v) => set(key, v)"
      />
    </template>
  </div>
</template>
