<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { byOrder } from '@/shared/contributions';
import { tr } from '@/shared/i18n/i18n';
import { OvButton, OvIcon, OvPopover } from '@/shared/ui';
import { createMenuOpen } from './shellCommands';
import { createItems, type CreateItem } from './slots';

/** The "Create" button: task and project from the core, the rest (message, portfolio, goal, page …) from plugins. */
const { t } = useI18n();
const { run, commands } = useServices();

const CORE: CreateItem[] = [
  { id: 'core.task', label: 'create.task', icon: 'check-circle', command: 'task.quickAdd', order: 10 },
  { id: 'core.project', label: 'create.project', icon: 'board', command: 'project.new', order: 20 },
  { id: 'core.invite', label: 'create.invite', icon: 'user-add', command: 'nav.people', order: 90 },
];
const items = computed(() => byOrder([...CORE, ...createItems]).filter((i) => commands.has(i.command)));

async function choose(item: CreateItem) {
  createMenuOpen.value = false;
  await run(item.command);
}
</script>

<template>
  <OvPopover v-model:open="createMenuOpen" :width="220" :label="t('create.title')">
    <template #trigger="{ toggle }">
      <OvButton
        variant="primary"
        size="sm"
        class="rounded-full"
        data-testid="create-button"
        :aria-expanded="createMenuOpen"
        @click="toggle"
      >
        <OvIcon name="add" /><span class="hidden sm:inline">{{ t('create.title') }}</span>
      </OvButton>
    </template>
    <div role="menu" class="flex flex-col">
      <OvButton
        v-for="item in items"
        :key="item.id"
        variant="bare"
        role="menuitem"
        :data-testid="`create-${item.id}`"
        class="flex items-center gap-2.5 rounded-md px-3 py-2 text-left hover:bg-base-200"
        @click="choose(item)"
      >
        <OvIcon :name="item.icon" />{{ tr(item.label) }}
      </OvButton>
    </div>
  </OvPopover>
</template>
