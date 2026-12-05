<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import type { PluginContext, Workspace } from '@/plugin-api';
import { OvButton, OvIcon, OvPageHeader, OvSelect } from '@/shared/ui';
import { builder } from './builder';
import { PRESETS } from './presets';
import RuleList from './RuleList.vue';

/** Automations: all rules grouped by project (or one project's, `?project=`), the rule gallery and "New rule". */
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
const shown = computed(() =>
  projectId.value
    ? projects.value.filter((p) => p.id === projectId.value)
    : projects.value.filter((p) => Object.values(ws.value.rules).some((r) => r.projectId === p.id)),
);
const options = computed(() => [
  { value: '', label: t('rules.allProjects') },
  ...projects.value.map((p) => ({ value: p.id, label: p.name })),
]);
const open = (preset = '') => Object.assign(builder, { projectId: projectId.value, ruleId: '', sectionId: '', preset, open: true });
</script>

<template>
  <section class="mx-auto max-w-5xl px-6 py-8">
    <OvPageHeader :title="t('rules.title')" :subtitle="t('rules.subtitle')" />
    <div class="mb-6 flex flex-wrap items-center gap-3">
      <OvSelect v-model="projectId" :options="options" :label="t('rules.project')" data-testid="rules-project" />
      <OvButton variant="primary" :disabled="!projectId" data-testid="rules-new" @click="open()"
        ><OvIcon name="add" />{{ t('rules.newRule') }}</OvButton
      >
      <span v-if="!projectId" class="text-sm opacity-60">{{ t('rules.pickProject') }}</span>
    </div>

    <h2 class="mb-2 font-semibold">{{ t('rules.gallery') }}</h2>
    <div class="mb-8 grid gap-2 sm:grid-cols-2 lg:grid-cols-4" data-testid="rules-gallery">
      <OvButton
        v-for="p in PRESETS"
        :key="p.id"
        variant="bare"
        class="flex items-start gap-2 rounded-box border border-base-300 p-3 text-left text-sm hover:bg-base-200 disabled:opacity-50"
        :disabled="!projectId"
        @click="open(p.id)"
      >
        <OvIcon :name="p.icon" class="mt-0.5 shrink-0 text-primary" />
        <span>{{ t(`rules.presets.${p.id}`) }}</span>
      </OvButton>
    </div>

    <div class="flex flex-col gap-6">
      <section v-for="p in shown" :key="p.id">
        <h2 class="mb-2 flex items-center gap-2 font-semibold">
          <OvButton variant="bare" class="hover:underline" :to="`/projects/${p.id}`">{{ p.name }}</OvButton>
        </h2>
        <RuleList :ctx="ctx" :project-id="p.id" />
      </section>
      <p v-if="!shown.length" class="text-sm opacity-60">{{ t('rules.noRules') }}</p>
    </div>
  </section>
</template>
