<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { dates, persisted, type PluginContext, type Workspace } from '@/plugin-api';
import { OvTextarea } from '@/shared/ui';
import type { HomeWidget } from './index';
import MyTasksWidget from './MyTasksWidget.vue';
import PeopleWidget from './PeopleWidget.vue';
import ProjectsWidget from './ProjectsWidget.vue';

/** The Home page: date, greeting, the week in numbers and the widgets. */
const { ctx, widgets } = defineProps<{ ctx: PluginContext; widgets: HomeWidget[] }>();
const { t, locale } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const me = computed(() => ws.value.users[ws.value.meId]);
const notes = persisted(ctx.storage, 'notepad', '');

const greeting = computed(() => {
  const h = new Date().getHours();
  return t(h < 12 ? 'home.morning' : h < 18 ? 'home.afternoon' : 'home.evening', { name: me.value?.name.split(' ')[0] ?? '' });
});
const dateText = computed(() => new Date().toLocaleDateString(locale.value, { weekday: 'long', day: 'numeric', month: 'long' }));
const weekStart = dates.startOfWeek(dates.today());
const doneThisWeek = computed(
  () =>
    Object.values(ws.value.tasks).filter(
      (x) => x.completed && x.completedById === ws.value.meId && (x.completedAt ?? '').slice(0, 10) >= weekStart,
    ).length,
);
const collaborators = computed(() => {
  const mine = Object.values(ws.value.tasks).filter((x) => x.followerIds.includes(ws.value.meId));
  return new Set(mine.flatMap((x) => x.followerIds).filter((id) => id !== ws.value.meId)).size;
});
const extra = computed(() => [...widgets].sort((a, b) => (a.order ?? 100) - (b.order ?? 100)));
</script>

<template>
  <section class="mx-auto max-w-6xl px-4 py-8 sm:px-6">
    <p class="text-center text-sm opacity-60">{{ dateText }}</p>
    <h1 class="mt-1 text-center font-display text-3xl font-semibold" data-testid="home-greeting">{{ greeting }}</h1>
    <div
      class="mx-auto mt-4 flex w-fit max-w-full flex-wrap items-center justify-center gap-x-6 gap-y-1 rounded-box bg-base-200 px-6 py-2 text-sm"
    >
      <span>{{ t('home.myWeek') }}</span>
      <span class="flex items-center gap-1.5"
        ><strong class="text-lg">{{ doneThisWeek }}</strong
        >{{ t('home.tasksDone') }}</span
      >
      <span class="flex items-center gap-1.5"
        ><strong class="text-lg">{{ collaborators }}</strong
        >{{ t('home.collaborators') }}</span
      >
    </div>
    <div class="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-2 [&>*]:min-w-0">
      <MyTasksWidget :ctx="ctx" />
      <ProjectsWidget :ctx="ctx" />
      <component :is="w.component" v-for="w in extra" :key="w.id" v-bind="w.props" :class="w.size === 'full' ? 'lg:col-span-2' : ''" />
      <PeopleWidget :ctx="ctx" />
      <section class="rounded-box border border-base-300 p-5">
        <h2 class="mb-2 font-semibold">{{ t('home.notepad') }}</h2>
        <OvTextarea
          v-model="notes"
          :rows="8"
          :aria-label="t('home.notepad')"
          :placeholder="t('home.notepadPlaceholder')"
          data-testid="home-notepad"
        />
      </section>
    </div>
  </section>
</template>
