<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { OvAvatar, OvButton, OvChip, OvIcon, OvInput, OvPopover, OvToggle } from '@/shared/ui';
import { fieldText } from '@/workspace/queries';
import type { CustomField, Task } from '@/workspace/types';
import { useWorkspaceStore } from '@/workspace/workspaceStore';
import { formulaValue } from './formula';

/**
 * Shows and edits one custom field of a task, by type: options as coloured chips, numbers, dates, people,
 * checkboxes, text; formulas are computed and read-only. Changes go through `task.setField`.
 */
const { task, field, compact = false } = defineProps<{ task: Task; field: CustomField; compact?: boolean }>();
const { t } = useI18n();
const { run } = useServices();
const store = useWorkspaceStore();
const open = shallowRef(false);

const value = computed(() => task.values[field.id]);
const option = computed(() => field.options.find((o) => o.id === value.value));
const selected = computed(() => (Array.isArray(value.value) ? value.value : []));
const text = computed(() => (field.type === 'formula' ? formulaValue(store.ws, task, field) : fieldText(store.ws, field, value.value)));
const draft = shallowRef('');

const set = (v: unknown) => run('task.setField', { id: task.id, fieldId: field.id, value: v });
function toggleMulti(id: string) {
  const next = selected.value.includes(id) ? selected.value.filter((x) => x !== id) : [...selected.value, id];
  void set(next.length ? next : null);
}
function commitDraft() {
  if (draft.value !== String(value.value ?? '')) {
    void set(draft.value);
  }
}
const checked = computed({ get: () => value.value === true, set: (v: boolean) => void set(v || null) });
</script>

<template>
  <OvToggle v-if="field.type === 'checkbox'" v-model="checked" :label="compact ? '' : field.name" :aria-label="field.name" />
  <span v-else-if="field.type === 'formula'" class="px-1 text-sm tabular-nums" :title="field.formula">{{ text || '–' }}</span>
  <OvPopover v-else v-model:open="open" :width="240" :label="field.name">
    <template #trigger="{ toggle }">
      <OvButton
        variant="bare"
        class="flex min-h-6 w-full min-w-0 items-center gap-1 overflow-hidden rounded-md px-1 py-0.5 text-left hover:bg-base-200"
        :aria-label="`${field.name}: ${text || t('task.empty')}`"
        @click.stop="
          draft = String(value ?? '');
          toggle();
        "
      >
        <OvChip v-if="field.type === 'enum' && option" :color="option.color">{{ option.name }}</OvChip>
        <template v-else-if="field.type === 'multi_enum' && selected.length">
          <OvChip v-for="id in selected" :key="id" :color="field.options.find((o) => o.id === id)?.color">{{
            field.options.find((o) => o.id === id)?.name
          }}</OvChip>
        </template>
        <template v-else-if="field.type === 'people' && selected.length">
          <OvAvatar v-for="id in selected" :key="id" :name="store.ws.users[id]?.name" :color="store.ws.users[id]?.color" size="xs" />
        </template>
        <span v-else-if="text" class="truncate text-sm tabular-nums">{{ text }}</span>
        <span v-else class="text-sm opacity-40">{{ compact ? '' : '–' }}</span>
      </OvButton>
    </template>
    <template v-if="field.type === 'enum' || field.type === 'multi_enum'">
      <OvButton
        v-for="o in field.options.filter((x) => x.enabled)"
        :key="o.id"
        variant="bare"
        class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 hover:bg-base-200"
        @click="field.type === 'enum' ? (set(o.id), (open = false)) : toggleMulti(o.id)"
      >
        <OvChip :color="o.color">{{ o.name }}</OvChip>
        <OvIcon v-if="o.id === value || selected.includes(o.id)" name="check" class="ml-auto text-primary" />
      </OvButton>
      <OvButton
        v-if="value != null"
        variant="bare"
        class="flex w-full items-center gap-2 rounded-md border-t border-base-300 px-2 py-1.5 hover:bg-base-200"
        @click="(set(null), (open = false))"
      >
        <OvIcon name="close" />{{ t('task.clear') }}
      </OvButton>
    </template>
    <template v-else-if="field.type === 'people'">
      <OvButton
        v-for="u in Object.values(store.ws.users)"
        :key="u.id"
        variant="bare"
        class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 hover:bg-base-200"
        @click="toggleMulti(u.id)"
      >
        <OvAvatar :name="u.name" :color="u.color" size="xs" />{{ u.name }}
        <OvIcon v-if="selected.includes(u.id)" name="check" class="ml-auto text-primary" />
      </OvButton>
    </template>
    <div v-else class="flex gap-1 p-1">
      <OvInput
        v-model="draft"
        size="sm"
        :type="field.type === 'date' ? 'date' : ['number', 'currency', 'percent'].includes(field.type) ? 'number' : 'text'"
        :aria-label="field.name"
        @keydown.enter="(commitDraft(), (open = false))"
      />
      <OvButton size="sm" variant="primary" :aria-label="t('common.apply')" @click="(commitDraft(), (open = false))"
        ><OvIcon name="check"
      /></OvButton>
    </div>
  </OvPopover>
</template>
