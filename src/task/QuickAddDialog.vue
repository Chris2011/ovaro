<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { useServices } from '@/app/services';
import { OvAvatar, OvButton, OvColorDot, OvDialog, OvIcon, OvInput, OvToggle } from '@/shared/ui';
import { useWorkspaceStore } from '@/workspace/workspaceStore';
import DueLabel from './DueLabel.vue';
import { parseQuickAdd } from './quickAdd';
import { quickAddOpen } from './taskPaneCommands';

/** Quick add (Tab+Q or Create → Task): one line, with @person, #project and a date word understood. */
const { t } = useI18n();
const { run } = useServices();
const store = useWorkspaceStore();
const route = useRoute();
const line = shallowRef('');
const keepOpen = shallowRef(false);

const parsed = computed(() => parseQuickAdd(store.ws, line.value));
// On a project page new tasks go there unless the line says #another.
const projectId = computed(() => parsed.value.projectId ?? (route.name === 'project' ? String(route.params.id) : undefined));
watch(quickAddOpen, (open) => open && (line.value = ''));

async function create(open: boolean) {
  const p = parsed.value;
  if (!p.name) {
    return;
  }
  const assigneeId = p.assigneeId ?? (projectId.value ? undefined : store.ws.meId);
  const r = await run<string>('task.create', { name: p.name, projectId: projectId.value, assigneeId, dueOn: p.dueOn });
  if (!r.ok) {
    return;
  }
  line.value = '';
  if (!keepOpen.value) {
    quickAddOpen.value = false;
  }
  if (open) {
    await run('task.open', { id: r.value });
  }
}
</script>

<template>
  <OvDialog v-model:open="quickAddOpen" :label="t('quickAdd.title')" :close-label="t('nav.close')">
    <div class="p-5" data-testid="quick-add">
      <h2 class="mb-3 font-display text-lg">{{ t('quickAdd.title') }}</h2>
      <OvInput
        v-if="quickAddOpen"
        v-model="line"
        autofocus
        :placeholder="t('quickAdd.placeholder')"
        :aria-label="t('quickAdd.title')"
        data-testid="quick-add-input"
        @keydown.enter.prevent="create($event.ctrlKey || $event.metaKey)"
      />
      <div class="mt-3 flex min-h-6 flex-wrap items-center gap-3 text-sm opacity-80">
        <span v-if="parsed.assigneeId" class="flex items-center gap-1.5"
          ><OvAvatar :name="store.ws.users[parsed.assigneeId]?.name" :color="store.ws.users[parsed.assigneeId]?.color" size="xs" />{{
            store.ws.users[parsed.assigneeId]?.name
          }}</span
        >
        <span v-if="projectId" class="flex items-center gap-1.5"
          ><OvColorDot :color="store.ws.projects[projectId]?.color" />{{ store.ws.projects[projectId]?.name }}</span
        >
        <span v-else class="flex items-center gap-1.5"><OvIcon name="check-circle" />{{ t('nav.myTasks') }}</span>
        <span v-if="parsed.dueOn" class="flex items-center gap-1.5"><OvIcon name="calendar" /><DueLabel :due="parsed.dueOn" /></span>
      </div>
      <p class="mt-2 text-xs opacity-60">{{ t('quickAdd.hint') }}</p>
      <div class="mt-4 flex items-center justify-end gap-2">
        <OvToggle v-model="keepOpen" class="mr-auto" :label="t('quickAdd.keepOpen')" />
        <OvButton @click="create(true)">{{ t('quickAdd.createAndOpen') }}</OvButton>
        <OvButton variant="primary" :disabled="!parsed.name" data-testid="quick-add-create" @click="create(false)">{{
          t('quickAdd.create')
        }}</OvButton>
      </div>
    </div>
  </OvDialog>
</template>
