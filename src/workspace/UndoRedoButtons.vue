<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { tr } from '@/shared/i18n/i18n';
import { OvIcon, OvIconButton } from '@/shared/ui';
import { useWorkspaceStore } from './workspaceStore';

const { t } = useI18n();
const store = useWorkspaceStore();
const { run } = useServices();

const withStep = (base: string, step?: string) => (step ? `${t(base)}: ${tr(step)}` : t(base));
const undoTitle = computed(() => withStep('nav.undo', store.undoLabel));
const redoTitle = computed(() => withStep('nav.redo', store.redoLabel));
</script>

<template>
  <OvIconButton size="sm" :label="undoTitle" :disabled="!store.canUndo" data-testid="undo" @click="run('edit.undo')"
    ><OvIcon name="undo"
  /></OvIconButton>
  <OvIconButton size="sm" :label="redoTitle" :disabled="!store.canRedo" data-testid="redo" @click="run('edit.redo')"
    ><OvIcon name="redo"
  /></OvIconButton>
</template>
