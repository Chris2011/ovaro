<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import type { Id, PluginContext, Workspace } from '@/plugin-api';
import { OvBadge, OvButton, OvEmpty, OvIcon, OvIconButton, OvPageHeader, OvSelect } from '@/shared/ui';

/** All forms (or one project's, `?project=`): open, edit, delete, and "New form" for the chosen project. */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const ws = computed(() => ctx.workspace.get() as Workspace);

const projects = computed(() => Object.values(ws.value.projects).filter((p) => p.kind === 'project' && !p.archived));
const projectId = computed({
  get: () => String(route.query.project ?? ''),
  set: (id: string) => void router.replace({ query: id ? { project: id } : {} }),
});
const options = computed(() => [
  { value: '', label: t('forms.allProjects') },
  ...projects.value.map((p) => ({ value: p.id, label: p.name })),
]);
const forms = computed(() => Object.values(ws.value.forms).filter((f) => !projectId.value || f.projectId === projectId.value));

async function create() {
  const r = await ctx.commands.execute<Id>('form.create', { projectId: projectId.value });
  if (r.ok) {
    await router.push(`/forms/${r.value}/edit`);
  } else {
    ctx.ui.toast({ kind: 'error', text: r.error.message });
  }
}
</script>

<template>
  <section class="mx-auto max-w-5xl px-6 py-8">
    <OvPageHeader :title="t('forms.title')" :subtitle="t('forms.subtitle')" />
    <div class="mb-6 flex flex-wrap items-center gap-3">
      <OvSelect v-model="projectId" :options="options" :label="t('forms.project')" />
      <OvButton variant="primary" :disabled="!projectId" data-testid="forms-new" @click="create"
        ><OvIcon name="add" />{{ t('forms.new') }}</OvButton
      >
      <span v-if="!projectId" class="text-sm opacity-60">{{ t('forms.pickProject') }}</span>
    </div>
    <ul v-if="forms.length" class="flex flex-col divide-y divide-base-300 rounded-box border border-base-300" data-testid="forms-list">
      <li v-for="f in forms" :key="f.id" class="flex flex-wrap items-center gap-3 px-4 py-3">
        <OvIcon name="form" class="text-primary" />
        <div class="min-w-0 flex-1">
          <OvButton variant="bare" class="font-medium hover:underline" :to="`/forms/${f.id}/edit`">{{ f.name }}</OvButton>
          <p class="truncate text-sm opacity-60">{{ ws.projects[f.projectId]?.name }}</p>
        </div>
        <OvBadge :tone="f.open ? 'success' : 'neutral'">{{ f.open ? t('forms.isOpen') : t('forms.isClosed') }}</OvBadge>
        <span class="text-sm opacity-70">{{ t('forms.submissions', { n: f.submissions }, f.submissions) }}</span>
        <OvButton size="sm" variant="ghost" :to="`/forms/${f.id}`"><OvIcon name="external" />{{ t('forms.openForm') }}</OvButton>
        <OvIconButton size="sm" :label="t('forms.edit')" @click="router.push(`/forms/${f.id}/edit`)"><OvIcon name="edit" /></OvIconButton>
        <OvIconButton size="sm" :label="t('forms.delete')" @click="ctx.commands.execute('form.delete', { id: f.id })"
          ><OvIcon name="delete"
        /></OvIconButton>
      </li>
    </ul>
    <OvEmpty v-else icon="form" :title="t('forms.emptyTitle')" :text="t('forms.emptyText')" />
  </section>
</template>
