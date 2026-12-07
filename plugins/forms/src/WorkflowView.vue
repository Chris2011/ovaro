<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { queries, type Id, type PluginContext, type Project, type Rule, type Workspace } from '@/plugin-api';
import { OvBadge, OvButton, OvIcon } from '@/shared/ui';

/**
 * The Workflow tab: how work flows through a project. Left the intake (forms, task templates, tasks that also live in
 * other projects), then one column per section with the rules that fire when a task moves there, and "+ Add rule".
 */
const { ctx, project } = defineProps<{ ctx: PluginContext; project: Project }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const has = (id: string) => ctx.commands.list().some((c) => c.id === id);

const forms = computed(() => Object.values(ws.value.forms).filter((f) => f.projectId === project.id));
const taskTemplates = computed(() => Object.values(ws.value.templates).filter((x) => x.kind === 'task'));
const multiHomed = computed(() => queries.projectTasks(ws.value, project.id).filter((x) => x.memberships.length > 1).length);
const rules = computed(() => Object.values(ws.value.rules).filter((r) => r.projectId === project.id));
const sections = computed(() =>
  queries.sectionsOf(ws.value, project).map((s) => ({
    section: s,
    open: s.taskIds.filter((id) => !ws.value.tasks[id]?.completed).length,
    rules: rules.value.filter((r) => r.trigger.type === 'task-moved' && r.trigger.sectionId === s.id),
  })),
);
const otherRules = computed(() => rules.value.filter((r) => r.trigger.type !== 'task-moved'));

function openBuilder(params: { sectionId?: Id; ruleId?: Id }) {
  if (has('rules.openBuilder')) {
    void ctx.commands.execute('rules.openBuilder', { projectId: project.id, ...params });
  } else {
    void ctx.ui.navigate(`/rules?project=${encodeURIComponent(project.id)}`);
  }
}
async function useTemplate(templateId: Id) {
  const r = await ctx.commands.execute<Id>('template.applyTask', { templateId, projectId: project.id });
  if (r.ok) {
    await ctx.ui.openTask(r.value);
  } else {
    ctx.ui.toast({ kind: 'error', text: r.error.message });
  }
}
async function newForm() {
  const r = await ctx.commands.execute<Id>('form.create', { projectId: project.id });
  if (r.ok) {
    await ctx.ui.navigate(`/forms/${r.value}/edit`);
  }
}
const ruleTitle = (r: Rule) => `${r.name} – ${r.actions.map((a) => t(`view-workflow.actions.${a.type}`)).join(', ')}`;
</script>

<template>
  <div class="flex min-h-0 flex-1 gap-3 overflow-x-auto px-6 py-4" data-testid="workflow">
    <section
      class="flex w-72 shrink-0 flex-col gap-3 rounded-box border border-dashed border-base-300 bg-base-200 p-3"
      data-testid="workflow-intake"
    >
      <h3 class="flex items-center gap-2 font-semibold"><OvIcon name="inbox" />{{ t('view-workflow.intake') }}</h3>

      <div class="flex flex-col gap-1">
        <h4 class="text-xs font-semibold tracking-wide uppercase opacity-60">{{ t('view-workflow.forms') }}</h4>
        <OvButton
          v-for="f in forms"
          :key="f.id"
          variant="bare"
          class="flex items-center gap-2 rounded-md bg-base-100 px-2 py-1.5 text-left text-sm hover:shadow"
          :to="`/forms/${f.id}/edit`"
        >
          <OvIcon name="form" :size="14" class="text-primary" />
          <span class="flex-1 truncate">{{ f.name }}</span>
          <OvBadge :tone="f.open ? 'success' : 'neutral'">{{ f.submissions }}</OvBadge>
        </OvButton>
        <OvButton v-if="has('form.create')" variant="ghost" size="xs" class="self-start" @click="newForm"
          ><OvIcon name="add" />{{ t('view-workflow.addForm') }}</OvButton
        >
      </div>

      <div class="flex flex-col gap-1">
        <h4 class="text-xs font-semibold tracking-wide uppercase opacity-60">{{ t('view-workflow.taskTemplates') }}</h4>
        <OvButton
          v-for="x in taskTemplates"
          :key="x.id"
          variant="bare"
          class="flex items-center gap-2 rounded-md bg-base-100 px-2 py-1.5 text-left text-sm hover:shadow"
          :title="t('view-workflow.useTemplate')"
          @click="useTemplate(x.id)"
        >
          <OvIcon name="layers" :size="14" class="text-primary" />
          <span class="flex-1 truncate">{{ x.name }}</span>
          <OvIcon name="add" :size="14" class="opacity-60" />
        </OvButton>
        <p v-if="!taskTemplates.length" class="text-xs opacity-60">{{ t('view-workflow.noTemplates') }}</p>
      </div>

      <div class="flex flex-col gap-1">
        <h4 class="text-xs font-semibold tracking-wide uppercase opacity-60">{{ t('view-workflow.otherProjects') }}</h4>
        <p class="text-sm">{{ t('view-workflow.multiHomed', { n: multiHomed }, multiHomed) }}</p>
      </div>

      <div v-if="otherRules.length" class="flex flex-col gap-1">
        <h4 class="text-xs font-semibold tracking-wide uppercase opacity-60">{{ t('view-workflow.otherRules') }}</h4>
        <OvButton
          v-for="r in otherRules"
          :key="r.id"
          variant="bare"
          class="flex items-center gap-2 rounded-md bg-base-100 px-2 py-1.5 text-left text-sm hover:shadow"
          :title="ruleTitle(r)"
          @click="openBuilder({ ruleId: r.id })"
        >
          <OvIcon name="rules" :size="14" :class="r.enabled ? 'text-warning' : 'opacity-40'" />
          <span class="flex-1 truncate">{{ r.name }}</span>
        </OvButton>
      </div>
    </section>

    <template v-for="col in sections" :key="col.section.id">
      <OvIcon name="arrow-right" class="mt-4 shrink-0 opacity-40" />
      <section
        class="flex w-64 shrink-0 flex-col gap-2 rounded-box bg-base-200 p-3"
        :data-section="col.section.id"
        data-testid="workflow-section"
      >
        <header class="flex items-center gap-2">
          <h3 class="flex-1 truncate font-semibold">{{ ctx.i18n.t(col.section.name) }}</h3>
          <OvIcon
            v-if="col.section.marksComplete"
            name="check-circle"
            :size="14"
            class="text-success"
            :label="t('view-workflow.marksComplete')"
          />
          <span class="text-xs opacity-60">{{ t('view-workflow.openTasks', { n: col.open }, col.open) }}</span>
        </header>
        <p class="text-xs opacity-60">{{ t('view-workflow.whenMovedHere') }}</p>
        <OvButton
          v-for="r in col.rules"
          :key="r.id"
          variant="bare"
          class="flex flex-col items-start gap-0.5 rounded-md border-l-4 bg-base-100 px-2 py-1.5 text-left text-sm hover:shadow"
          :class="r.enabled ? 'border-warning' : 'border-base-300 opacity-60'"
          :title="ruleTitle(r)"
          data-testid="workflow-rule"
          @click="openBuilder({ ruleId: r.id })"
        >
          <span class="flex w-full items-center gap-1 font-medium"
            ><OvIcon name="rules" :size="12" /><span class="truncate">{{ r.name }}</span></span
          >
          <span class="w-full truncate text-xs opacity-60">{{
            r.actions.map((a) => t(`view-workflow.actions.${a.type}`)).join(' · ')
          }}</span>
        </OvButton>
        <OvButton
          variant="ghost"
          size="xs"
          class="self-start"
          data-testid="workflow-add-rule"
          @click="openBuilder({ sectionId: col.section.id })"
          ><OvIcon name="add" />{{ t('view-workflow.addRule') }}</OvButton
        >
      </section>
    </template>
  </div>
</template>
