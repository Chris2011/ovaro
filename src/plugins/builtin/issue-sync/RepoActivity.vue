<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext, Project } from '@/plugin-api';
import { OvButton, OvEmpty, OvIcon } from '@/shared/ui';
import type { Activity } from './types';

/**
 * The "Repository" tab: open pull requests (merge requests) and discussions of the linked repository. They stay there –
 * each opens in its own app; only the issues are tasks here.
 */
const { ctx, project } = defineProps<{ ctx: PluginContext; project: Project }>();
const { t } = useI18n();
const items = shallowRef<Activity[]>([]);
const error = shallowRef('');
const loading = shallowRef(false);
async function load() {
  loading.value = true;
  error.value = '';
  const r = await ctx.commands.execute<Activity[]>('issue-sync.activity', { projectId: project.id });
  loading.value = false;
  if (r.ok) {
    items.value = r.value;
  } else {
    error.value = r.error.message;
  }
}
watch(() => project.id, load, { immediate: true });
const pulls = computed(() => items.value.filter((i) => i.kind === 'pull'));
const discussions = computed(() => items.value.filter((i) => i.kind === 'discussion'));
const app = computed(() => project.source?.label ?? '');
const groups = computed(() => [
  { key: 'pulls', title: t(project.source?.app === 'gitlab' ? 'issue-sync.mergeRequests' : 'issue-sync.pullRequests'), list: pulls.value },
  { key: 'discussions', title: t('issue-sync.discussions'), list: discussions.value },
]);
</script>

<template>
  <section class="mx-auto max-w-3xl px-6 py-6 max-sm:px-4" data-testid="repo-activity">
    <div class="mb-4 flex flex-wrap items-center gap-2">
      <p class="flex-1 text-sm opacity-70">{{ t('issue-sync.repoHint', { app }) }}</p>
      <OvButton size="sm" variant="ghost" :disabled="loading" @click="load"><OvIcon name="repeat" />{{ t('issue-sync.refresh') }}</OvButton>
      <OvButton v-if="project.source?.url" size="sm" variant="ghost" :href="project.source.url" target="_blank" rel="noopener noreferrer"
        ><OvIcon name="external" />{{ t('issue-sync.openIn', { app }) }}</OvButton
      >
    </div>
    <p v-if="error" role="alert" class="mb-4 text-sm text-error">{{ error }}</p>
    <p v-if="loading && !items.length" class="text-sm opacity-60">{{ t('issue-sync.loading') }}</p>
    <OvEmpty v-else-if="!items.length && !error" icon="check-circle" :title="t('issue-sync.nothingOpen')" />
    <template v-for="g in groups" :key="g.key">
      <section v-if="g.list.length" class="mb-6">
        <h2 class="mb-2 text-sm font-semibold">
          {{ g.title }} <span class="opacity-60">{{ g.list.length }}</span>
        </h2>
        <ul class="flex flex-col divide-y divide-base-300 rounded-box border border-base-300">
          <li v-for="item in g.list" :key="item.url">
            <OvButton
              variant="bare"
              :href="item.url"
              target="_blank"
              rel="noopener noreferrer"
              class="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-base-200"
            >
              <OvIcon :name="item.kind === 'pull' ? 'share' : 'comment'" :size="15" class="shrink-0 opacity-60" />
              <span class="min-w-0 flex-1 truncate">{{ item.title }}</span>
              <span class="shrink-0 text-xs opacity-60">{{ item.author }} · {{ new Date(item.updatedAt).toLocaleDateString() }}</span>
              <OvIcon name="external" :size="13" class="shrink-0 opacity-50" />
            </OvButton>
          </li>
        </ul>
      </section>
    </template>
  </section>
</template>
