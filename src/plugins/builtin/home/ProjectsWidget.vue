<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { queries, type PluginContext, type Workspace } from '@/plugin-api';
import { OvButton, OvColorDot, OvIcon } from '@/shared/ui';

/** Recently opened projects (then the rest), and "Create project". */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const projects = computed(() => {
  const all = Object.values(ws.value.projects).filter((p) => p.kind === 'project' && !p.archived);
  const recent = ws.value.recent.filter((r) => r.startsWith('project:')).map((r) => r.slice(8));
  return [...all].sort((a, b) => (recent.indexOf(a.id) + 1 || 999) - (recent.indexOf(b.id) + 1 || 999)).slice(0, 8);
});
</script>

<template>
  <section class="rounded-box border border-base-300 p-5">
    <header class="mb-3 flex items-center justify-between">
      <h2 class="font-semibold">{{ t('home.projects') }}</h2>
      <OvButton variant="bare" to="/projects" class="text-sm opacity-60 hover:underline">{{ t('home.browse') }}</OvButton>
    </header>
    <div class="grid gap-2 sm:grid-cols-2">
      <OvButton
        variant="bare"
        class="flex items-center gap-3 rounded-lg border border-dashed border-base-300 p-2 hover:bg-base-200"
        @click="ctx.commands.execute('project.new')"
      >
        <span class="grid size-10 place-items-center rounded-lg border border-dashed border-base-content/30"><OvIcon name="add" /></span
        >{{ t('home.createProject') }}
      </OvButton>
      <OvButton
        v-for="p in projects"
        :key="p.id"
        variant="bare"
        :to="`/projects/${p.id}`"
        class="flex items-center gap-3 rounded-lg p-2 hover:bg-base-200"
      >
        <OvColorDot :color="p.color" size="lg" />
        <span class="min-w-0">
          <span class="block truncate text-sm font-medium">{{ p.name }}</span>
          <span class="block text-xs opacity-60">{{
            t('home.openTasks', { n: queries.projectTasks(ws, p.id).filter((x) => !x.completed).length })
          }}</span>
        </span>
      </OvButton>
    </div>
  </section>
</template>
