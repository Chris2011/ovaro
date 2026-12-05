<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext, Workspace } from '@/plugin-api';
import { OvButton, OvColorDot, OvEmpty, OvPageHeader } from '@/shared/ui';

/** "New message" outside a project: pick the project, then its composer opens. */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
const projects = computed(() =>
  Object.values((ctx.workspace.get() as Workspace).projects).filter((p) => p.kind === 'project' && !p.archived),
);
</script>

<template>
  <section class="mx-auto max-w-2xl px-6 py-8">
    <OvPageHeader :title="t('messages.new')" :subtitle="t('messages.pickProject')" />
    <OvEmpty v-if="!projects.length" icon="project" :title="t('messages.noProjects')" />
    <ul class="flex flex-col gap-1">
      <li v-for="p in projects" :key="p.id">
        <OvButton
          variant="bare"
          :to="`/projects/${p.id}/messages?compose=1`"
          class="flex items-center gap-3 rounded-lg p-2 hover:bg-base-200"
        >
          <OvColorDot :color="p.color" size="md" />{{ p.name }}
        </OvButton>
      </li>
    </ul>
  </section>
</template>
