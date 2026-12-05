<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext, Project } from '@/plugin-api';
import ConnectedWork from './ConnectedWork.vue';
import type { OverviewSection } from './index';
import KeyResources from './KeyResources.vue';
import MarkdownBlock from './MarkdownBlock.vue';
import Milestones from './Milestones.vue';
import ProjectProgress from './ProjectProgress.vue';
import ProjectRoles from './ProjectRoles.vue';

/** The Overview tab: what the project is about (left) and who, where and how far (right). */
const { ctx, project, sections } = defineProps<{ ctx: PluginContext; project: Project; sections: OverviewSection[] }>();
const { t } = useI18n();
const extra = computed(() => [...sections].sort((a, b) => (a.order ?? 100) - (b.order ?? 100)));
const save = (field: 'description' | 'brief', text: string) => ctx.commands.execute('project.update', { id: project.id, [field]: text });
</script>

<template>
  <div class="mx-auto grid max-w-6xl gap-8 px-6 py-6 lg:grid-cols-[minmax(0,1fr)_20rem]" data-testid="project-overview">
    <div class="flex min-w-0 flex-col gap-8">
      <MarkdownBlock
        :title="t('view-overview.descriptionTitle')"
        :text="project.description"
        :placeholder="t('view-overview.descriptionPlaceholder')"
        @save="save('description', $event)"
      />
      <component :is="s.component" v-for="s in extra" :key="s.id" v-bind="s.props" :project="project" />
      <Milestones :ctx="ctx" :project="project" />
      <MarkdownBlock
        :title="t('view-overview.brief')"
        :text="project.brief ?? ''"
        :placeholder="t('view-overview.briefPlaceholder')"
        @save="save('brief', $event)"
      />
    </div>
    <aside class="flex min-w-0 flex-col gap-8">
      <ProjectProgress :ctx="ctx" :project="project" />
      <ProjectRoles :ctx="ctx" :project="project" />
      <KeyResources :ctx="ctx" :project="project" />
      <ConnectedWork :ctx="ctx" :project="project" />
    </aside>
  </div>
</template>
