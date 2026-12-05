<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { SectionCount, type PluginContext, type Task, type Workspace } from '@/plugin-api';
import { OvIcon, OvIconButton, OvInlineText } from '@/shared/ui';

/** Head of a board column: its name (renamable), card count against the WIP limit, the "Done" mark and quick actions. */
const {
  ctx,
  sectionId,
  label,
  tasks,
  hiddenDone = 0,
} = defineProps<{
  ctx: PluginContext;
  sectionId: string;
  label: string;
  tasks: Task[];
  hiddenDone?: number;
}>();
const emit = defineEmits<{ add: []; showDone: [] }>();
const { t } = useI18n();
const section = computed(() => (ctx.workspace.get() as Workspace).sections[sectionId]);
const over = computed(() => !!section.value?.wipLimit && tasks.filter((x) => !x.completed).length > section.value.wipLimit);
const run = (id: string, params?: unknown) => ctx.commands.execute(id, params);
</script>

<template>
  <header class="group/col flex items-center gap-1 px-2 pt-2" draggable="true">
    <SectionCount :count="tasks.length" :hidden-done="hiddenDone" :limit="section?.wipLimit" :over="over" @show-done="emit('showDone')" />
    <OvInlineText
      v-if="!label.startsWith('myTasks.')"
      class="font-semibold"
      :value="t(label)"
      :label="t('view-board.columnName')"
      @commit="(name) => run('section.update', { id: sectionId, name })"
    />
    <h3 v-else class="px-1.5 font-semibold">{{ t(label) }}</h3>
    <OvIcon v-if="section?.marksComplete" name="check-circle" :size="14" class="text-success" :label="t('view-board.doneColumn')" />
    <OvIconButton
      size="xs"
      class="ml-auto opacity-0 group-hover/col:opacity-100 focus:opacity-100"
      :label="t('view-board.addCard')"
      @click="emit('add')"
      ><OvIcon name="add"
    /></OvIconButton>
    <OvIconButton
      size="xs"
      class="opacity-0 group-hover/col:opacity-100 focus:opacity-100"
      :label="section?.marksComplete ? t('view-board.unmarkDone') : t('view-board.markDone')"
      @click="run('section.update', { id: sectionId, marksComplete: !section?.marksComplete })"
    >
      <OvIcon name="check" />
    </OvIconButton>
  </header>
</template>
