<script setup lang="ts">
import { shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext, Project } from '@/plugin-api';
import { OvButton, OvIcon, OvIconButton, OvInput } from '@/shared/ui';

/** Key resources: links that matter for the project, with a small form to add one. */
const { ctx, project } = defineProps<{ ctx: PluginContext; project: Project }>();
const { t } = useI18n();
const adding = shallowRef(false);
const title = shallowRef('');
const url = shallowRef('');

async function add() {
  const result = await ctx.commands.execute('resource.add', { projectId: project.id, title: title.value, url: url.value });
  if (!result.ok) {
    ctx.ui.toast({ kind: 'error', text: 'view-overview.invalidUrl' });
    return;
  }
  title.value = '';
  url.value = '';
  adding.value = false;
}
const remove = (index: number) => ctx.commands.execute('resource.remove', { projectId: project.id, index });
</script>

<template>
  <section :aria-label="t('view-overview.resources')">
    <h2 class="mb-2 text-lg font-semibold">{{ t('view-overview.resources') }}</h2>
    <ul class="flex flex-col gap-1">
      <li v-for="(r, i) in project.resources" :key="`${i}-${r.url}`" class="group flex items-center gap-2">
        <OvIcon name="link" class="shrink-0 opacity-60" />
        <OvButton
          variant="bare"
          :href="r.url"
          target="_blank"
          rel="noopener noreferrer"
          class="min-w-0 flex-1 truncate text-sm text-primary hover:underline"
        >
          {{ r.title }}
        </OvButton>
        <OvIconButton
          size="xs"
          class="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
          :label="t('view-overview.removeResource', { name: r.title })"
          @click="remove(i)"
        >
          <OvIcon name="close" />
        </OvIconButton>
      </li>
    </ul>
    <form v-if="adding" class="mt-2 flex flex-col gap-2" @submit.prevent="add">
      <OvInput v-model="url" type="url" size="sm" required :aria-label="t('view-overview.url')" :placeholder="t('view-overview.url')" />
      <OvInput v-model="title" size="sm" :aria-label="t('view-overview.linkTitle')" :placeholder="t('view-overview.linkTitle')" />
      <div class="flex justify-end gap-2">
        <OvButton size="sm" variant="ghost" @click="adding = false">{{ t('common.cancel') }}</OvButton>
        <OvButton size="sm" variant="primary" type="submit">{{ t('common.add') }}</OvButton>
      </div>
    </form>
    <OvButton v-else variant="ghost" size="sm" class="mt-1" @click="adding = true"
      ><OvIcon name="add" />{{ t('view-overview.addResource') }}</OvButton
    >
  </section>
</template>
