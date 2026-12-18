<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { useServices } from '@/app/services';
import { OvButton, OvIcon } from '@/shared/ui';
import { RESTORE_MS } from '@/task/deleteTasks';
import { toast } from '@/toast/toasts';
import type { Project } from '@/workspace/types';
import { projectMenuItems } from './projectMenu';

/**
 * The entries of a project's menu – duplicate, archive, those of plugins, delete. The "…" in the project header and
 * the right click on a project in the sidebar show the same; `done` closes the menu around it.
 */
const { project } = defineProps<{ project: Project }>();
const emit = defineEmits<{ done: [] }>();
const { t } = useI18n();
const { run, commands } = useServices();
const router = useRouter();

const extra = computed(() => projectMenuItems.filter((i) => commands.has(i.command)));
const ITEM = 'flex items-center gap-2 rounded-md px-3 py-1.5 text-left hover:bg-base-200';

async function menu(command: string, params: Record<string, unknown> = {}) {
  emit('done');
  await run(command, { id: project.id, projectId: project.id, ...params });
}
async function duplicate() {
  emit('done');
  const r = await run<string>('project.duplicate', { id: project.id });
  if (r.ok) {
    await router.push(`/projects/${r.value}`);
  }
}
async function archive() {
  const archived = !project.archived;
  await menu('project.update', { archived });
  if (archived) {
    const { id, name } = project;
    toast({
      kind: 'info',
      text: 'toast.projectArchived',
      params: { name },
      action: { label: 'toast.restore', run: () => run('project.update', { id, archived: false }) },
      timeoutMs: RESTORE_MS,
    });
  }
}
async function remove() {
  emit('done');
  // leave the project's page only if it is the one open
  const here = router.currentRoute.value.path.startsWith(`/projects/${project.id}`);
  const r = await run<boolean>('project.remove', { id: project.id });
  if (r.ok && r.value && here) {
    await router.push('/projects');
  }
}
</script>

<template>
  <div role="menu" class="flex flex-col" :aria-label="t('project.menu')">
    <OvButton variant="bare" role="menuitem" :class="ITEM" data-testid="project-menu-duplicate" @click="duplicate"
      ><OvIcon name="copy" />{{ t('project.duplicate') }}</OvButton
    >
    <OvButton variant="bare" role="menuitem" :class="ITEM" data-testid="project-menu-archive" @click="archive">
      <OvIcon name="archive" />{{ project.archived ? t('project.unarchive') : t('project.archive') }}
    </OvButton>
    <OvButton
      v-for="item in extra"
      :key="item.id"
      variant="bare"
      role="menuitem"
      :class="ITEM"
      :data-testid="`project-menu-${item.id}`"
      @click="menu(item.command)"
    >
      <OvIcon :name="item.icon" />{{ t(item.label) }}
    </OvButton>
    <OvButton variant="bare" role="menuitem" :class="[ITEM, 'text-error']" data-testid="project-menu-delete" @click="remove"
      ><OvIcon name="delete" />{{ t('project.delete') }}</OvButton
    >
  </div>
</template>
