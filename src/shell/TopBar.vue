<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { formatKeybinding } from '@/commands/keybindings';
import { useSettings } from '@/settings/settingsStore';
import { OvButton, OvIcon, OvIconButton, OvShortcut } from '@/shared/ui';
import SyncState from '@/workspace/SyncState.vue';
import UndoRedoButtons from '@/workspace/UndoRedoButtons.vue';
import CreateMenu from './CreateMenu.vue';

/** Top bar: Create menu, the search field that opens the command bar, undo/redo, AI, sync state, theme. */
const { t } = useI18n();
const { run, commands } = useServices();
const settings = useSettings();
const searchKey = formatKeybinding('Mod+K');
</script>

<template>
  <header class="flex h-12 shrink-0 items-center gap-2 border-b border-base-300 bg-base-100 px-3 ov-no-print">
    <OvIconButton v-if="settings.sidebarCollapsed" size="sm" :label="t('commands.toggleSidebar')" @click="run('nav.toggleSidebar')">
      <OvIcon name="list" />
    </OvIconButton>
    <CreateMenu />
    <OvButton
      variant="bare"
      class="mx-auto flex h-8 min-w-0 flex-1 max-w-xl items-center gap-2 rounded-full border border-base-300 bg-base-200 px-3 text-sm text-base-content/60 hover:border-primary/50"
      data-testid="open-palette"
      @click="run('app.palette')"
    >
      <OvIcon name="search" />
      <span class="flex-1 truncate text-left">{{ t('topbar.search') }}</span>
      <OvShortcut class="hidden md:inline-flex">{{ searchKey }}</OvShortcut>
    </OvButton>
    <span class="hidden items-center sm:flex"><UndoRedoButtons /></span>
    <OvButton
      v-if="commands.has('ai-assistant.open')"
      variant="bare"
      class="flex h-8 items-center gap-1.5 rounded-full bg-gradient-to-r from-brand-via to-brand-to px-3 text-sm font-medium text-white"
      data-testid="open-ai"
      @click="run('ai-assistant.open')"
    >
      <OvIcon name="ai" /><span class="hidden sm:inline">{{ t('topbar.ai') }}</span>
    </OvButton>
    <SyncState />
    <OvIconButton size="sm" :label="t('theme.toggle')" @click="run('app.toggleTheme')"><OvIcon name="moon" /></OvIconButton>
  </header>
</template>
