<script setup lang="ts">
import { watchImmediate } from '@vueuse/core';
import { computed, shallowRef, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { tr } from '@/shared/i18n/i18n';
import ProjectDot from '@/projects/ProjectDot.vue';
import ProjectMenuItems from '@/projects/ProjectMenuItems.vue';
import { SIDEBAR_WIDTH, useSettings } from '@/settings/settingsStore';
import {
  OvButton,
  OvColorDot,
  OvContextMenu,
  OvIcon,
  OvIconButton,
  OvInput,
  OvMenu,
  OvMenuItem,
  OvPopover,
  OvResizeHandle,
} from '@/shared/ui';
import { useWorkspaceStore } from '@/workspace/workspaceStore';
import { activeHub } from './shellCommands';
import { SIDEBAR_SORTS, sortSidebar } from './sidebarSort';
import { hubItems } from './slots';

/**
 * The second column: entries of the active hub (core ones plus those plugins register), and in the Work hub the
 * favourites and the projects by team, sorted as chosen (name by default), with one filter for both once there are
 * many; in the People hub the teams.
 */
const { t } = useI18n();
const { run } = useServices();
const store = useWorkspaceStore();
const settings = useSettings();
const sortOpen = shallowRef(false);
const setSort = (sort: string) => {
  sortOpen.value = false;
  void run('app.setSidebarSort', { sort });
};

const items = computed(() => hubItems(activeHub.value));

// follows a drag at once; the setting is written when the drag ends
const width = shallowRef<number>(settings.sidebarWidth);
watchImmediate(
  () => settings.sidebarWidth,
  (w) => (width.value = w),
);
const saveWidth = (w: number) => void run('app.setSidebarWidth', { width: w });

// right click on a project: its menu, as behind "…" in its header
const contextMenu = useTemplateRef<InstanceType<typeof OvContextMenu>>('contextMenu');
const menuOpen = shallowRef(false);
const menuProjectId = shallowRef('');
const menuProject = computed(() => store.ws.projects[menuProjectId.value]);
function openMenu(e: MouseEvent, projectId: string) {
  menuProjectId.value = projectId;
  contextMenu.value?.show(e);
}

const open = shallowRef({ favorites: true, projects: true, teams: true });

const ICON_OF: Record<string, string> = {
  project: 'list',
  portfolio: 'portfolio',
  goal: 'target',
  page: 'files',
  tag: 'tag',
  user: 'user',
};
const allFavorites = computed(() =>
  store.ws.favorites
    .map((ref) => {
      const [kind, id] = ref.split(':') as [string, string];
      const ws = store.ws;
      const entity =
        kind === 'project'
          ? ws.projects[id]
          : kind === 'portfolio'
            ? ws.portfolios[id]
            : kind === 'goal'
              ? ws.goals[id]
              : kind === 'page'
                ? ws.pages[id]
                : undefined;
      if (!entity) {
        return undefined;
      }
      const name = 'name' in entity ? entity.name : 'title' in entity ? entity.title : '';
      const color = 'color' in entity ? entity.color : undefined;
      const to = kind === 'project' ? `/projects/${id}` : `/${kind}s/${id}`;
      const createdAt = 'createdAt' in entity ? entity.createdAt : undefined;
      const project = kind === 'project' ? ws.projects[id] : undefined;
      return { ref, name, color, project, to, createdAt, icon: ICON_OF[kind] ?? 'circle' };
    })
    .filter((f) => !!f),
);

const teams = computed(() => Object.values(store.ws.teams).sort((a, b) => a.name.localeCompare(b.name)));
/** From this many projects on the list gets a filter field. */
const FILTER_FROM = 8;
const query = shallowRef('');
const matches = (name: string) => {
  const q = query.value.trim().toLowerCase();
  return !q || name.toLowerCase().includes(q);
};
const favorites = computed(() =>
  sortSidebar(
    allFavorites.value.filter((f) => matches(f.name)),
    settings.sidebarSort,
  ),
);
// oldest first, so "order added" is the order they were created in
const activeProjects = computed(() =>
  Object.values(store.ws.projects)
    .filter((p) => p.kind === 'project' && !p.archived)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
);
const projectsByTeam = computed(() => {
  const projects = sortSidebar(
    activeProjects.value.filter((p) => matches(p.name)),
    settings.sidebarSort,
  );
  // projects another app keeps in sync get a group per app ("Synced with GitHub"); imported ones whose sync is off do not
  const synced = (p: (typeof projects)[number]) => !!p.source && !p.source.paused;
  const apps = [...new Set(projects.filter(synced).map((p) => p.source!.label))].sort((a, b) => a.localeCompare(b));
  const bySource = apps.map((app) => ({
    id: `source:${app}`,
    name: t('nav.syncedGroup', { app }),
    projects: projects.filter((p) => synced(p) && p.source!.label === app),
  }));
  const own = projects.filter((p) => !synced(p));
  const groups = teams.value.map((team) => ({ id: team.id, name: team.name, projects: own.filter((p) => p.teamId === team.id) }));
  const loose = own.filter((p) => !p.teamId || !store.ws.teams[p.teamId]);
  return [...(loose.length ? [{ id: 'none', name: t('nav.noTeam'), projects: loose }] : []), ...groups, ...bySource].filter(
    (g) => g.projects.length,
  );
});

/** A group's projects are shown – always while filtering, so nothing found stays hidden. */
const groupOpen = (id: string) => !!query.value.trim() || !settings.collapsedGroups.includes(id);

const starred = (id: string) => store.ws.favorites.includes(`project:${id}`);
const toggle = (key: keyof typeof open.value) => (open.value = { ...open.value, [key]: !open.value[key] });
</script>

<template>
  <div
    class="relative flex w-60 shrink-0 ov-no-print md:w-(--ov-sidebar-w) max-md:fixed max-md:inset-y-0 max-md:left-16 max-md:z-40 max-md:shadow-xl"
    :style="{ '--ov-sidebar-w': `${width}px` }"
  >
    <aside
      class="flex min-w-0 flex-1 flex-col overflow-y-auto border-r border-base-300 bg-base-200 px-2 py-3"
      :aria-label="t(`hubs.${activeHub}`)"
    >
      <div class="mb-2 flex items-center justify-between px-2">
        <h2 class="font-display text-lg font-semibold">{{ t(`hubs.${activeHub}`) }}</h2>
        <OvIconButton size="xs" :label="t('commands.toggleSidebar')" @click="run('nav.toggleSidebar')"
          ><OvIcon name="collapse"
        /></OvIconButton>
      </div>
      <nav class="flex flex-col gap-0.5">
        <OvButton
          v-for="item in items"
          :key="item.id"
          variant="bare"
          :to="item.to"
          :data-testid="`nav-${item.id}`"
          class="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-base-300/60"
          active-class="bg-base-300 font-medium"
        >
          <OvIcon :name="item.icon" :size="17" />
          <span class="flex-1 truncate">{{ tr(item.label) }}</span>
          <span v-if="item.badge && item.badge() > 0" class="rounded-full bg-primary px-1.5 text-[11px] text-primary-content">{{
            item.badge()
          }}</span>
        </OvButton>
      </nav>

      <template v-if="activeHub === 'work'">
        <!-- in a box of its own: as a flex item of the sidebar the field itself would shrink when the list is long -->
        <div v-if="activeProjects.length + allFavorites.length >= FILTER_FROM" class="mt-4 px-1">
          <OvInput
            v-model="query"
            type="search"
            size="sm"
            :placeholder="t('nav.filterProjects')"
            :aria-label="t('nav.filterProjects')"
            data-testid="sidebar-project-filter"
          />
        </div>
        <p v-if="query && !favorites.length && !projectsByTeam.length" class="mt-2 px-2 text-xs opacity-60">{{ t('projects.none') }}</p>
        <section v-if="favorites.length" class="mt-4">
          <OvButton
            variant="bare"
            class="flex w-full items-center gap-1 px-2 py-1 text-xs font-semibold tracking-wide uppercase opacity-60"
            :aria-expanded="open.favorites"
            @click="toggle('favorites')"
          >
            <OvIcon :name="open.favorites ? 'down' : 'next'" :size="14" />{{ t('nav.favorites') }}
          </OvButton>
          <div v-if="open.favorites" class="flex flex-col gap-0.5">
            <OvButton
              @contextmenu="fav.project && openMenu($event, fav.project.id)"
              v-for="fav in favorites"
              :key="fav.ref"
              variant="bare"
              :to="fav.to"
              class="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-base-300/60"
              active-class="bg-base-300 font-medium"
            >
              <ProjectDot v-if="fav.project" :project="fav.project" />
              <OvColorDot v-else-if="fav.color" :color="fav.color" />
              <OvIcon v-else :name="fav.icon" :size="15" />
              <span class="truncate">{{ fav.name }}</span>
            </OvButton>
          </div>
        </section>
        <section class="mt-4">
          <div class="flex items-center justify-between pr-1">
            <OvButton
              variant="bare"
              class="flex items-center gap-1 px-2 py-1 text-xs font-semibold tracking-wide uppercase opacity-60"
              :aria-expanded="open.projects"
              @click="toggle('projects')"
            >
              <OvIcon :name="open.projects ? 'down' : 'next'" :size="14" />{{ t('nav.projects') }}
            </OvButton>
            <span class="flex items-center">
              <OvPopover v-model:open="sortOpen" :width="220" align="end" :label="t('nav.sort')">
                <template #trigger="{ toggle }">
                  <OvIconButton size="xs" :label="t('nav.sort')" :aria-expanded="sortOpen" data-testid="sidebar-sort" @click="toggle"
                    ><OvIcon name="sort"
                  /></OvIconButton>
                </template>
                <OvMenu class="p-1" role="menu" :aria-label="t('nav.sort')">
                  <OvMenuItem
                    v-for="s in SIDEBAR_SORTS"
                    :key="s"
                    role="menuitemradio"
                    :aria-checked="settings.sidebarSort === s"
                    :active="settings.sidebarSort === s"
                    :data-testid="`sidebar-sort-${s}`"
                    @select="setSort(s)"
                    >{{ t(`nav.sortBy.${s}`) }}</OvMenuItem
                  >
                </OvMenu>
              </OvPopover>
              <OvIconButton size="xs" :label="t('commands.projectNew')" data-testid="sidebar-new-project" @click="run('project.new')"
                ><OvIcon name="add"
              /></OvIconButton>
            </span>
          </div>
          <div v-if="open.projects" class="flex flex-col gap-2">
            <div v-for="group in projectsByTeam" :key="group.id">
              <OvButton
                variant="bare"
                class="flex w-full items-center gap-1 rounded-md px-2 py-1 text-xs opacity-60 hover:bg-base-300/60 hover:opacity-100"
                :aria-expanded="groupOpen(group.id)"
                :data-testid="`sidebar-group-${group.id}`"
                @click="run('nav.toggleProjectGroup', { id: group.id })"
              >
                <OvIcon :name="groupOpen(group.id) ? 'down' : 'next'" :size="12" />
                <span class="min-w-0 truncate">{{ group.name }}</span>
                <span class="ml-auto pl-1 tabular-nums">{{ group.projects.length }}</span>
              </OvButton>
              <template v-if="groupOpen(group.id)">
                <div
                  v-for="p in group.projects"
                  :key="p.id"
                  class="group/project flex items-center rounded-md hover:bg-base-300/60"
                  :data-testid="`sidebar-project-${p.id}`"
                  @contextmenu="openMenu($event, p.id)"
                >
                  <OvButton
                    variant="bare"
                    :to="`/projects/${p.id}`"
                    class="flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-2 py-1.5 text-sm"
                    active-class="bg-base-300 font-medium"
                  >
                    <ProjectDot :project="p" />
                    <span class="min-w-0 flex-1 truncate">{{ p.name }}</span>
                  </OvButton>
                  <OvButton
                    variant="bare"
                    class="mx-1 shrink-0 rounded p-0.5 transition-[opacity,scale] hover:bg-base-300 active:scale-90"
                    :class="starred(p.id) ? 'text-warning' : 'opacity-50 hover:opacity-100'"
                    :aria-label="starred(p.id) ? t('project.unstar') : t('project.star')"
                    :aria-pressed="starred(p.id)"
                    data-testid="sidebar-star"
                    @click="run('favorite.toggle', { ref: `project:${p.id}` })"
                  >
                    <OvIcon name="star" :size="14" :filled="starred(p.id)" />
                  </OvButton>
                </div>
              </template>
            </div>
          </div>
        </section>
      </template>

      <section v-if="activeHub === 'people'" class="mt-4">
        <p class="px-2 py-1 text-xs font-semibold tracking-wide uppercase opacity-60">{{ t('nav.teams') }}</p>
        <OvButton
          v-for="team in teams"
          :key="team.id"
          variant="bare"
          :to="`/teams/${team.id}`"
          class="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-base-300/60"
          active-class="bg-base-300 font-medium"
        >
          <OvColorDot :color="team.color" />
          <span class="truncate">{{ team.name }}</span>
        </OvButton>
      </section>
    </aside>
    <OvResizeHandle
      v-model="width"
      class="max-md:hidden"
      :min="SIDEBAR_WIDTH.min"
      :max="SIDEBAR_WIDTH.max"
      :initial="SIDEBAR_WIDTH.initial"
      :label="t('nav.resizeSidebar')"
      data-testid="sidebar-resize"
      @commit="saveWidth"
    />
    <OvContextMenu ref="contextMenu" v-model:open="menuOpen" :label="t('project.menu')">
      <ProjectMenuItems v-if="menuProject" :project="menuProject" @done="menuOpen = false" />
    </OvContextMenu>
  </div>
</template>
