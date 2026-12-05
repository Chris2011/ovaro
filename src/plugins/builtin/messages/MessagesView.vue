<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import type { PluginContext, Project, Workspace } from '@/plugin-api';
import { OvButton, OvEmpty, OvIcon } from '@/shared/ui';
import MessageComposer from './MessageComposer.vue';
import MessageThread from './MessageThread.vue';

/** The Messages tab: the project's conversations, newest first, and "New message" (opened by `?compose=1`). */
const { ctx, project } = defineProps<{ ctx: PluginContext; project: Project }>();
const { t } = useI18n();
const route = useRoute();
const composing = shallowRef(false);
watch(
  () => route.query.compose,
  (compose) => (composing.value ||= compose === '1'),
  { immediate: true },
);
const messages = computed(() =>
  Object.values((ctx.workspace.get() as Workspace).messages)
    .filter((m) => m.target.type === 'project' && m.target.id === project.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
);
</script>

<template>
  <div class="mx-auto flex max-w-3xl flex-col gap-4 px-6 py-6">
    <MessageComposer v-if="composing" :ctx="ctx" :project="project" @done="composing = false" />
    <OvButton v-else variant="primary" size="sm" class="self-start" data-testid="message-new" @click="composing = true">
      <OvIcon name="add" />{{ t('messages.new') }}
    </OvButton>
    <OvEmpty v-if="!messages.length && !composing" icon="message" :title="t('messages.empty')" :text="t('messages.emptyText')" />
    <MessageThread v-for="m in messages" :key="m.id" :ctx="ctx" :project="project" :message="m" />
  </div>
</template>
