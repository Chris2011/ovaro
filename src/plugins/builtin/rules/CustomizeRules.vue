<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext, Project, Workspace } from '@/plugin-api';
import { OvButton, OvIcon, OvIconButton, OvToggle } from '@/shared/ui';

/** The rules of a project in its "Customize" panel: switch each on or off, open one, or start a new one. */
const { ctx, project } = defineProps<{ ctx: PluginContext; project: Project }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();
const rules = computed(() => Object.values((ctx.workspace.get() as Workspace).rules).filter((r) => r.projectId === project.id));
function open(ruleId?: string) {
  emit('close');
  void ctx.commands.execute('rules.openBuilder', { projectId: project.id, ...(ruleId && { ruleId }) });
}
</script>

<template>
  <section data-testid="customize-rules">
    <h3 class="font-medium">{{ t('rules.nav') }}</h3>
    <p class="mb-2 text-xs opacity-60">{{ t('rules.customizeHint') }}</p>
    <ul class="mb-2 flex flex-col">
      <li v-for="r in rules" :key="r.id" class="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-base-200">
        <OvToggle
          class="min-w-0 flex-1"
          :model-value="r.enabled"
          :label="r.name"
          @update:model-value="ctx.commands.execute('rule.toggle', { id: r.id })"
        />
        <OvIcon v-if="r.bundleId" name="briefcase" :size="12" class="opacity-50" :label="t('rules.fromBundle')" />
        <OvIconButton size="xs" :label="t('rules.editRule')" @click="open(r.id)"><OvIcon name="edit" /></OvIconButton>
      </li>
    </ul>
    <OvButton
      variant="bare"
      class="flex items-center gap-1 rounded-md px-2 py-1 text-sm opacity-70 hover:bg-base-200 hover:opacity-100"
      @click="open()"
    >
      <OvIcon name="add" :size="14" />{{ t('rules.newRule') }}
    </OvButton>
  </section>
</template>
