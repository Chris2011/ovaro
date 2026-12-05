<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { dates, queries, type PluginContext, type Workspace } from '@/plugin-api';
import { OvAvatar, OvButton } from '@/shared/ui';

/** People I work with and how they are doing: overdue, completed, upcoming. */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const now = dates.today();
const rows = computed(() =>
  Object.values(ws.value.users).map((u) => {
    const tasks = Object.values(ws.value.tasks).filter((x) => x.assigneeId === u.id);
    return {
      u,
      overdue: tasks.filter((x) => queries.isOverdue(x, now)).length,
      done: tasks.filter((x) => x.completed).length,
      upcoming: tasks.filter((x) => !x.completed && (!x.dueOn || x.dueOn >= now)).length,
    };
  }),
);
</script>

<template>
  <section class="rounded-box border border-base-300 p-5">
    <h2 class="mb-3 font-semibold">{{ t('home.people') }}</h2>
    <ul class="flex flex-col gap-1">
      <li v-for="r in rows" :key="r.u.id">
        <OvButton variant="bare" :to="`/people/${r.u.id}`" class="flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-base-200">
          <OvAvatar :name="r.u.name" :color="r.u.color" size="md" />
          <span class="flex-1 truncate">{{ r.u.name }}</span>
          <span class="w-20 shrink-0 text-xs" :class="r.overdue ? 'text-error' : 'opacity-50'">{{
            t('home.nOverdue', { n: r.overdue })
          }}</span>
          <span class="hidden w-20 text-xs opacity-60 sm:inline">{{ t('home.nDone', { n: r.done }) }}</span>
          <span class="hidden w-20 text-xs opacity-60 sm:inline">{{ t('home.nUpcoming', { n: r.upcoming }) }}</span>
        </OvButton>
      </li>
    </ul>
  </section>
</template>
