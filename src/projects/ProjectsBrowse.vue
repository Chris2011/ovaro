<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { OvAvatar, OvButton, OvIcon, OvIconButton, OvInput, OvProgress, OvSegmentedControl, OvSelect } from '@/shared/ui';
import ProjectDot from './ProjectDot.vue';
import { progress, projectTasks } from '@/workspace/queries';
import { useWorkspaceStore } from '@/workspace/workspaceStore';

/**
 * All projects: search; filter by all / favourites / mine (owner or member), by team and active/archived; a star per
 * row adds the project to the favourites.
 */
const { t } = useI18n();
const { run } = useServices();
const store = useWorkspaceStore();
const query = shallowRef('');
const show = shallowRef<'active' | 'archived'>('active');
const scope = shallowRef<'all' | 'favorites' | 'mine'>('all');
const team = shallowRef('');

const teams = computed(() => [
  { value: '', label: t('projects.allTeams') },
  ...Object.values(store.ws.teams).map((x) => ({ value: x.id, label: x.name })),
  { value: '-', label: t('nav.noTeam') },
]);
const starred = (id: string) => store.ws.favorites.includes(`project:${id}`);

const rows = computed(() => {
  const q = query.value.trim().toLowerCase();
  const me = store.ws.meId;
  return Object.values(store.ws.projects)
    .filter(
      (p) =>
        p.kind === 'project' &&
        p.archived === (show.value === 'archived') &&
        (!q || p.name.toLowerCase().includes(q)) &&
        (scope.value !== 'favorites' || starred(p.id)) &&
        (scope.value !== 'mine' || p.ownerId === me || p.memberIds.includes(me)) &&
        (!team.value || (team.value === '-' ? !p.teamId : p.teamId === team.value)),
    )
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((p) => ({
      p,
      team: p.teamId ? store.ws.teams[p.teamId] : undefined,
      owner: store.ws.users[p.ownerId],
      prog: progress(projectTasks(store.ws, p.id)),
      starred: starred(p.id),
    }));
});
</script>

<template>
  <section class="mx-auto max-w-5xl px-6 py-6">
    <div class="mb-4 flex flex-wrap items-center gap-3">
      <h1 class="font-display text-2xl font-semibold">{{ t('nav.projects') }}</h1>
      <OvButton variant="primary" size="sm" class="ml-auto" data-testid="browse-new-project" @click="run('project.new')"
        ><OvIcon name="add" />{{ t('commands.projectNew') }}</OvButton
      >
    </div>
    <div class="mb-4 flex flex-wrap items-center gap-3">
      <OvInput
        v-model="query"
        type="search"
        size="sm"
        class="max-w-xs"
        :placeholder="t('projects.search')"
        :aria-label="t('projects.search')"
      />
      <OvSegmentedControl
        v-model="scope"
        :label="t('projects.scope')"
        :options="[
          { value: 'all', label: t('projects.all') },
          { value: 'favorites', label: t('projects.favorites') },
          { value: 'mine', label: t('projects.mine') },
        ]"
      />
      <OvSelect v-model="team" size="sm" :options="teams" :label="t('projects.team')" />
      <OvSegmentedControl
        v-model="show"
        :label="t('projects.filter')"
        :options="[
          { value: 'active', label: t('projects.active') },
          { value: 'archived', label: t('projects.archived') },
        ]"
      />
      <span class="text-xs opacity-60" data-testid="projects-count">{{ t('projects.count', rows.length) }}</span>
    </div>
    <ul class="divide-y divide-base-300 rounded-box border border-base-300">
      <li v-for="r in rows" :key="r.p.id" class="group flex items-center hover:bg-base-200">
        <OvButton variant="bare" :to="`/projects/${r.p.id}`" class="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4">
          <ProjectDot :project="r.p" />
          <span class="min-w-0 flex-1">
            <span class="block truncate font-medium">{{ r.p.name }}</span>
            <span class="block truncate text-xs opacity-60">{{ r.team?.name ?? t('nav.noTeam') }}</span>
          </span>
          <span class="hidden w-40 items-center gap-2 sm:flex">
            <OvProgress :value="r.prog.done" :max="Math.max(1, r.prog.total)" :label="t('projects.progress')" />
            <span class="text-xs opacity-60">{{ r.prog.percent }}%</span>
          </span>
          <OvAvatar :name="r.owner?.name" :color="r.owner?.color" size="sm" />
        </OvButton>
        <OvIconButton
          size="sm"
          class="mx-2 transition-[opacity,scale] active:scale-90"
          :class="r.starred ? 'text-warning' : 'opacity-60 hover:opacity-100'"
          :label="r.starred ? t('project.unstar') : t('project.star')"
          :aria-pressed="r.starred"
          data-testid="project-star"
          @click="run('favorite.toggle', { ref: `project:${r.p.id}` })"
          ><OvIcon name="star" :filled="r.starred"
        /></OvIconButton>
      </li>
      <li v-if="!rows.length" class="px-4 py-8 text-center opacity-60">{{ t('projects.none') }}</li>
    </ul>
  </section>
</template>
