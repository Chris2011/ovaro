<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext, Project, Workspace } from '@/plugin-api';
import { OvButton, OvIcon, OvSelect } from '@/shared/ui';

/** Bundles in a project's "Customize" panel: which it belongs to, update them from here, join another, make a new one. */
const { ctx, project } = defineProps<{ ctx: PluginContext; project: Project }>();
const { t } = useI18n();
const all = computed(() => Object.values((ctx.workspace.get() as Workspace).bundles ?? {}));
const mine = computed(() => all.value.filter((b) => b.projectIds.includes(project.id)));
const joinOptions = computed(() => [
  { value: '', label: t('templates.bundles.join') },
  ...all.value.filter((b) => !b.projectIds.includes(project.id)).map((b) => ({ value: b.id, label: b.name })),
]);
const run = (id: string, params: unknown) => ctx.commands.execute(id, params);
</script>

<template>
  <section data-testid="customize-bundles">
    <h3 class="font-medium">{{ t('templates.bundles.title') }}</h3>
    <p class="mb-2 text-xs opacity-60">{{ t('templates.bundles.customizeHint') }}</p>
    <ul class="mb-2 flex flex-col">
      <li v-for="b in mine" :key="b.id" class="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-base-200">
        <OvIcon name="briefcase" :size="14" class="text-primary" />
        <span class="min-w-0 flex-1 truncate text-sm">{{ b.name }}</span>
        <OvButton size="xs" variant="ghost" @click="run('bundle.update', { id: b.id, fromProjectId: project.id })">{{
          t('templates.bundles.updateFromHere')
        }}</OvButton>
      </li>
    </ul>
    <div class="flex flex-wrap items-center gap-2">
      <OvSelect
        v-if="joinOptions.length > 1"
        :key="mine.length"
        size="sm"
        model-value=""
        :options="joinOptions"
        :label="t('templates.bundles.join')"
        @update:model-value="(id: string) => id && run('bundle.apply', { id, projectId: project.id })"
      />
      <OvButton
        variant="bare"
        class="flex items-center gap-1 rounded-md px-2 py-1 text-sm opacity-70 hover:bg-base-200 hover:opacity-100"
        @click="run('bundle.create', { projectId: project.id })"
      >
        <OvIcon name="add" :size="14" />{{ t('templates.bundles.makeFromHere') }}
      </OvButton>
    </div>
  </section>
</template>
