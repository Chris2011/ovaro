<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { OvButton, OvIcon, OvInput, OvPopover, OvSelect } from '@/shared/ui';
import type { CustomFieldType, Project } from '@/workspace/types';
import { useWorkspaceStore } from '@/workspace/workspaceStore';

/**
 * "Add field" for a project: pick one from the field library or make a new one (name, type, options). The trigger is
 * the default slot's `toggle`; without a slot a "+ Add field" button shows.
 */
const { project } = defineProps<{ project: Project }>();
const { t } = useI18n();
const { run } = useServices();
const store = useWorkspaceStore();
const open = shallowRef(false);
const query = shallowRef('');
const name = shallowRef('');
const type = shallowRef<CustomFieldType>('text');
const options = shallowRef('');

const TYPES: CustomFieldType[] = ['text', 'number', 'enum', 'multi_enum', 'date', 'people'];
const typeOptions = computed(() => TYPES.map((value) => ({ value, label: t(`fields.types.${value}`) })));
const library = computed(() => {
  const q = query.value.trim().toLowerCase();
  return Object.values(store.ws.customFields)
    .filter((f) => !project.customFieldIds.includes(f.id) && (!q || f.name.toLowerCase().includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name));
});
const withOptions = computed(() => type.value === 'enum' || type.value === 'multi_enum');

async function take(fieldId: string) {
  await run('project.addField', { id: project.id, fieldId });
  open.value = false;
}
async function create() {
  const r = await run('field.create', {
    name: name.value.trim(),
    type: type.value,
    projectId: project.id,
    ...(withOptions.value && {
      options: options.value
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean),
    }),
  });
  if (r.ok) {
    name.value = '';
    options.value = '';
    open.value = false;
  }
}
</script>

<template>
  <OvPopover v-model:open="open" :width="300" :label="t('fields.add')">
    <template #trigger="{ toggle }">
      <slot :toggle="toggle">
        <OvButton
          variant="bare"
          class="flex items-center gap-1 rounded-md px-2 py-1 text-sm opacity-70 hover:bg-base-200 hover:opacity-100"
          data-testid="add-field"
          @click.stop="toggle"
        >
          <OvIcon name="add" :size="14" />{{ t('fields.add') }}
        </OvButton>
      </slot>
    </template>
    <div class="flex flex-col gap-3 p-3 text-sm">
      <section class="flex flex-col gap-1">
        <h3 class="text-xs font-semibold opacity-60">{{ t('fields.fromLibrary') }}</h3>
        <OvInput v-model="query" size="sm" type="search" :placeholder="t('fields.searchLibrary')" :aria-label="t('fields.searchLibrary')" />
        <div class="flex max-h-40 flex-col overflow-y-auto">
          <OvButton
            v-for="f in library"
            :key="f.id"
            variant="bare"
            class="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left hover:bg-base-200"
            :data-testid="`library-field-${f.id}`"
            @click="take(f.id)"
          >
            <span class="truncate">{{ f.name }}</span>
            <span class="shrink-0 text-xs opacity-50">{{ t(`fields.types.${f.type}`) }}</span>
          </OvButton>
          <p v-if="!library.length" class="px-2 py-1.5 text-xs opacity-60">{{ t('fields.noneLeft') }}</p>
        </div>
      </section>
      <form class="flex flex-col gap-2 border-t border-base-300 pt-3" @submit.prevent="create">
        <h3 class="text-xs font-semibold opacity-60">{{ t('fields.new') }}</h3>
        <OvInput v-model="name" size="sm" :placeholder="t('fields.name')" :aria-label="t('fields.name')" data-testid="new-field-name" />
        <OvSelect v-model="type" size="sm" :options="typeOptions" :label="t('fields.type')" data-testid="new-field-type" />
        <OvInput
          v-if="withOptions"
          v-model="options"
          size="sm"
          :placeholder="t('fields.options')"
          :aria-label="t('fields.options')"
          data-testid="new-field-options"
        />
        <OvButton size="sm" variant="primary" :disabled="!name.trim()" data-testid="new-field-create" @click="create">{{
          t('fields.create')
        }}</OvButton>
      </form>
    </div>
  </OvPopover>
</template>
