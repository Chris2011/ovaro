<script setup lang="ts">
import type { PluginContext, Project } from '@/plugin-api';
import DashboardView from './DashboardView.vue';

/** The Dashboard tab of a project. */
defineProps<{ ctx: PluginContext; project: Project }>();
</script>

<template>
  <DashboardView :ctx="ctx" :target="{ type: 'project', id: project.id }" />
</template>
