<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { dates, type Id, type PluginContext, type Template, type Workspace } from '@/plugin-api';
import { OvButton, OvDialog, OvEmpty, OvIcon, OvIconButton, OvInput, OvPageHeader, OvSegmentedControl, OvSelect } from '@/shared/ui';
import { countTasks, type ProjectTemplateData, type TaskTemplateData, type TemplateTask } from './snapshot';
import TaskTemplateDialog from './TaskTemplateDialog.vue';

/** The template gallery: search, project and task templates, a preview, "Use template" and delete. */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
const router = useRouter();
const ws = computed(() => ctx.workspace.get() as Workspace);

const search = shallowRef('');
const kind = shallowRef<'all' | 'project' | 'task'>('all');
const selectedId = shallowRef<Id>('');
const kinds = computed(() => (['all', 'project', 'task'] as const).map((value) => ({ value, label: t(`templates.kinds.${value}`) })));
const list = computed(() =>
  Object.values(ws.value.templates)
    .filter((x) => kind.value === 'all' || x.kind === kind.value)
    .filter((x) => `${x.name} ${x.description}`.toLowerCase().includes(search.value.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name)),
);
const selected = computed(() => (selectedId.value ? ws.value.templates[selectedId.value] : undefined));
const project = computed(() => (selected.value?.kind === 'project' ? (selected.value.data as ProjectTemplateData) : undefined));
const task = computed(() => (selected.value?.kind === 'task' ? (selected.value.data as TaskTemplateData) : undefined));
const meta = (x: Template) =>
  x.kind === 'project'
    ? t('templates.projectMeta', {
        sections: (x.data as ProjectTemplateData).sections.length,
        tasks: countTasks(x.data as ProjectTemplateData),
      })
    : t('templates.taskMeta', { n: (x.data as TaskTemplateData).subtasks.length }, (x.data as TaskTemplateData).subtasks.length);
const days = (n?: number) => (n == null ? '' : n === 0 ? t('templates.day0') : t('templates.dayN', { n: n > 0 ? `+${n}` : n }));
const rows = (tasks: TemplateTask[], depth = 0): { task: TemplateTask; depth: number }[] =>
  tasks.flatMap((x) => [{ task: x, depth }, ...rows(x.subtasks, depth + 1)]);

// "Use template"
const using = shallowRef(false);
const newName = shallowRef('');
const startOn = shallowRef(dates.today());
const targetProject = shallowRef('');
const projects = computed(() =>
  Object.values(ws.value.projects)
    .filter((p) => p.kind === 'project' && !p.archived)
    .map((p) => ({ value: p.id, label: p.name })),
);
function use() {
  newName.value = selected.value?.name ?? '';
  startOn.value = dates.today();
  targetProject.value = projects.value[0]?.value ?? '';
  using.value = true;
}
async function apply() {
  const x = selected.value!;
  const r =
    x.kind === 'project'
      ? await ctx.commands.execute<Id>('template.apply', { templateId: x.id, name: newName.value, startOn: startOn.value })
      : await ctx.commands.execute<Id>('template.applyTask', { templateId: x.id, projectId: targetProject.value });
  if (!r.ok) {
    ctx.ui.toast({ kind: 'error', text: r.error.message });
    return;
  }
  using.value = false;
  if (x.kind === 'project') {
    await router.push(`/projects/${r.value}`);
  } else {
    await ctx.ui.openTask(r.value);
  }
}
async function remove() {
  await ctx.commands.execute('template.delete', { id: selectedId.value });
  selectedId.value = '';
}
const creating = shallowRef(false);
</script>

<template>
  <section class="mx-auto max-w-6xl px-6 py-8">
    <OvPageHeader :title="t('templates.title')" :subtitle="t('templates.subtitle')" />
    <div class="mb-5 flex flex-wrap items-center gap-3">
      <OvInput
        v-model="search"
        type="search"
        class="max-w-xs"
        :aria-label="t('templates.search')"
        :placeholder="t('templates.search')"
        data-testid="templates-search"
      />
      <OvSegmentedControl v-model="kind" :options="kinds" :label="t('templates.kind')" />
      <OvButton class="ml-auto" variant="outline" @click="creating = true"
        ><OvIcon name="add" />{{ t('templates.newTaskTemplate') }}</OvButton
      >
    </div>
    <p class="mb-4 text-sm opacity-60">{{ t('templates.howToSave') }}</p>
    <div v-if="list.length" class="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      <ul class="flex flex-col gap-2" data-testid="templates-list">
        <li v-for="x in list" :key="x.id">
          <OvButton
            variant="bare"
            class="flex w-full items-start gap-3 rounded-box border p-3 text-left hover:bg-base-200"
            :class="x.id === selectedId ? 'border-primary bg-base-200' : 'border-base-300'"
            :aria-pressed="x.id === selectedId"
            @click="selectedId = x.id"
          >
            <OvIcon :name="x.kind === 'project' ? 'project' : 'check-circle'" class="mt-0.5 text-primary" />
            <span class="min-w-0 flex-1">
              <span class="block truncate font-medium">{{ x.name }}</span>
              <span class="block truncate text-sm opacity-60">{{ meta(x) }}</span>
            </span>
          </OvButton>
        </li>
      </ul>
      <aside v-if="selected" class="flex flex-col gap-3 rounded-box border border-base-300 p-5" data-testid="template-preview">
        <div class="flex items-start gap-2">
          <div class="min-w-0 flex-1">
            <h2 class="font-display text-xl font-semibold">{{ selected.name }}</h2>
            <p v-if="selected.description" class="text-sm opacity-70">{{ selected.description }}</p>
          </div>
          <OvIconButton size="sm" :label="t('templates.delete')" @click="remove"><OvIcon name="delete" /></OvIconButton>
          <OvButton variant="primary" size="sm" data-testid="template-use" @click="use">{{ t('templates.use') }}</OvButton>
        </div>
        <template v-if="project">
          <p class="text-xs opacity-60">{{ project.base === 'start' ? t('templates.fromStart') : t('templates.fromToday') }}</p>
          <section v-for="(s, i) in project.sections" :key="i">
            <h3 class="border-b border-base-300 pb-1 text-sm font-semibold">{{ ctx.i18n.t(s.name) }}</h3>
            <ul class="mt-1 flex flex-col text-sm">
              <li v-for="r in rows(s.tasks)" :key="r.task.key" class="flex gap-2 py-0.5" :style="{ paddingLeft: `${r.depth * 1.25}rem` }">
                <OvIcon
                  :name="r.task.type === 'milestone' ? 'milestone' : r.task.type === 'approval' ? 'approval' : 'circle'"
                  :size="14"
                  class="mt-0.5 opacity-50"
                />
                <span class="flex-1 truncate">{{ r.task.name || t('templates.untitledTask') }}</span>
                <span class="text-xs opacity-60">{{ days(r.task.dueOffset) }}</span>
              </li>
            </ul>
          </section>
        </template>
        <template v-else-if="task">
          <p v-if="task.notes" class="text-sm whitespace-pre-line opacity-80">{{ task.notes }}</p>
          <p class="text-sm">
            <span v-if="task.assigneeId" class="mr-3">{{ t('templates.assignee') }}: {{ ws.users[task.assigneeId]?.name }}</span>
            <span v-if="task.dueOffset != null">{{ t('templates.due') }}: {{ days(task.dueOffset) }}</span>
          </p>
          <ul class="flex flex-col text-sm">
            <li v-for="(s, i) in task.subtasks" :key="i" class="flex gap-2 py-0.5">
              <OvIcon name="circle" :size="14" class="mt-0.5 opacity-50" />{{ s.name }}
            </li>
          </ul>
        </template>
      </aside>
      <p v-else class="text-sm opacity-60">{{ t('templates.pick') }}</p>
    </div>
    <OvEmpty v-else icon="layers" :title="t('templates.emptyTitle')" :text="t('templates.emptyText')" />

    <OvDialog v-model:open="using" :label="t('templates.use')" :close-label="t('templates.cancel')">
      <form v-if="selected" class="flex flex-col gap-4 p-5" @submit.prevent="apply">
        <h2 class="font-semibold">{{ t('templates.useTitle', { name: selected.name }) }}</h2>
        <template v-if="selected.kind === 'project'">
          <label class="flex flex-col gap-1 text-sm"
            >{{ t('templates.projectName') }}<OvInput v-model="newName" required data-testid="template-name"
          /></label>
          <label class="flex flex-col gap-1 text-sm">{{ t('templates.startOn') }}<OvInput v-model="startOn" type="date" required /></label>
        </template>
        <label v-else class="flex flex-col gap-1 text-sm"
          >{{ t('templates.inProject')
          }}<OvSelect v-model="targetProject" class="w-full" :options="projects" :label="t('templates.inProject')"
        /></label>
        <div class="flex justify-end gap-2">
          <OvButton variant="ghost" @click="using = false">{{ t('templates.cancel') }}</OvButton>
          <OvButton variant="primary" type="submit" data-testid="template-apply">{{
            selected.kind === 'project' ? t('templates.createProject') : t('templates.createTask')
          }}</OvButton>
        </div>
      </form>
    </OvDialog>
    <TaskTemplateDialog v-model:open="creating" :ctx="ctx" @created="(id: string) => (selectedId = id)" />
  </section>
</template>
