<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, type RouteLocationNormalizedLoaded } from 'vue-router';
import HelpDialog from '@/help/HelpDialog.vue';
import CommandPalette from '@/palette/CommandPalette.vue';
import NewProjectDialog from '@/projects/NewProjectDialog.vue';
import { useSettings } from '@/settings/settingsStore';
import AppRail from '@/shell/AppRail.vue';
import CornerItems from '@/shell/CornerItems.vue';
import HubSidebar from '@/shell/HubSidebar.vue';
import TopBar from '@/shell/TopBar.vue';
import { OvButton, OvTooltipHost } from '@/shared/ui';
import DeleteProjectDialog from '@/projects/DeleteProjectDialog.vue';
import DeleteTaskDialog from '@/task/DeleteTaskDialog.vue';
import QuickAddDialog from '@/task/QuickAddDialog.vue';
import TaskPaneHost from '@/task/TaskPaneHost.vue';
import ToastHost from '@/toast/ToastHost.vue';
import TourOverlay from '@/tours/TourOverlay.vue';

const { t } = useI18n();
const settings = useSettings();
const route = useRoute();
/** Pages for people outside (a form to fill in) show without the app's frame. */
const bare = computed(() => !!route.meta.bare);
/** One page per route and id: switching a project's tab keeps the page (and does not fade it). */
const pageKey = (r: RouteLocationNormalizedLoaded) => `${String(r.name ?? r.matched[0]?.path ?? r.path)}:${String(r.params.id ?? '')}`;
</script>

<template>
  <OvButton href="#main" variant="primary" class="fixed top-2 left-2 z-50 -translate-y-24 focus:translate-y-0">
    {{ t('nav.skipToContent') }}
  </OvButton>
  <div class="flex h-dvh overflow-hidden bg-base-100">
    <AppRail v-if="!bare" />
    <Transition
      enter-from-class="-translate-x-3 opacity-0"
      enter-active-class="transition duration-200 ease-out"
      leave-active-class="transition duration-150 ease-in"
      leave-to-class="-translate-x-3 opacity-0"
    >
      <HubSidebar v-if="!bare && !settings.sidebarCollapsed" />
    </Transition>
    <div class="flex min-w-0 flex-1 flex-col">
      <TopBar v-if="!bare" />
      <div class="relative flex min-h-0 flex-1">
        <main id="main" tabindex="-1" class="min-w-0 flex-1 overflow-auto">
          <RouterView v-slot="{ Component, route: page }">
            <!-- a new page fades in (a CSS animation: it never holds the old page back); tabs and the task pane do not -->
            <component :is="Component" :key="pageKey(page)" class="motion-safe:animate-[ov-fade-up_200ms_ease-out]" />
          </RouterView>
        </main>
        <TaskPaneHost />
      </div>
    </div>
    <CornerItems v-if="!bare" />
    <CommandPalette />
    <QuickAddDialog />
    <DeleteTaskDialog />
    <DeleteProjectDialog />
    <NewProjectDialog />
    <HelpDialog />
    <TourOverlay />
    <ToastHost />
    <OvTooltipHost />
  </div>
</template>
