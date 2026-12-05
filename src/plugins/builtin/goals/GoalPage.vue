<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { ActivityFeed, AssigneePicker, type PluginContext, type Workspace } from '@/plugin-api';
import { OvButton, OvEmpty, OvIcon, OvIconButton, OvInlineText, OvInput, OvSelect, OvTextarea } from '@/shared/ui';
import GoalLinks from './GoalLinks.vue';
import GoalMetric from './GoalMetric.vue';
import GoalRow from './GoalRow.vue';
import GoalStatus from './GoalStatus.vue';
import { subGoals, weightOf, wouldCycle } from './progress';
import StatusChip from './StatusChip.vue';

/** One goal: details, metric and progress, supporting work, sub-goals, status updates and comments. */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
const route = useRoute();
const ws = computed(() => ctx.workspace.get() as Workspace);
const goal = computed(() => ws.value.goals[String(route.params.id)]);
const run = (id: string, params: Record<string, unknown>) => ctx.commands.execute(id, params);
const update = (changes: Record<string, unknown>) => run('goal.update', { id: goal.value!.id, ...changes });

const teams = computed(() => [
  { value: '', label: t('goals.companyGoal') },
  ...Object.values(ws.value.teams).map((x) => ({ value: x.id, label: x.name })),
]);
const parents = computed(() => [
  { value: '', label: t('goals.noParent') },
  ...Object.values(ws.value.goals)
    .filter((g) => goal.value && !wouldCycle(ws.value, goal.value.id, g.id))
    .map((g) => ({ value: g.id, label: g.name })),
]);
const subs = computed(() => (goal.value ? subGoals(ws.value, goal.value.id) : []));

const description = shallowRef('');
watch(
  () => goal.value?.description,
  (d) => (description.value = d ?? ''),
  { immediate: true },
);

const comment = shallowRef('');
async function postComment() {
  if (comment.value.trim() && (await run('comment.add', { targetType: 'goal', targetId: goal.value!.id, text: comment.value })).ok) {
    comment.value = '';
  }
}
async function addSubGoal() {
  const r = await ctx.commands.execute<string>('goal.create', {
    name: t('goals.untitled'),
    parentId: goal.value!.id,
    teamId: goal.value!.teamId,
    timePeriod: goal.value!.timePeriod,
  });
  if (r.ok) {
    await ctx.ui.navigate(`/goals/${r.value}`);
  }
}
async function remove() {
  if (window.confirm(t('goals.confirmDelete', { name: goal.value!.name })) && (await run('goal.delete', { id: goal.value!.id })).ok) {
    await ctx.ui.navigate('/goals');
  }
}
</script>

<template>
  <OvEmpty v-if="!goal" icon="target" :title="t('goals.notFound')"
    ><OvButton to="/goals">{{ t('goals.backToGoals') }}</OvButton></OvEmpty
  >
  <article v-else class="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-8" data-testid="goal-page">
    <header class="flex items-start gap-3">
      <OvIconButton :label="t('goals.backToGoals')" to="/goals"><OvIcon name="back" /></OvIconButton>
      <div class="min-w-0 flex-1">
        <OvInlineText size="xl" :value="goal.name" :label="t('goals.goalName')" @commit="(v) => update({ name: v })" />
        <div class="mt-1 flex items-center gap-2 px-1.5">
          <StatusChip :status="goal.status" /><span class="text-sm opacity-60">{{ goal.timePeriod }}</span>
        </div>
      </div>
      <OvIconButton :label="t('goals.delete')" @click="remove"><OvIcon name="delete" /></OvIconButton>
    </header>

    <dl class="grid gap-x-6 gap-y-3 sm:grid-cols-[10rem_1fr]">
      <dt class="text-sm opacity-60">{{ t('goals.owner') }}</dt>
      <dd><AssigneePicker :assignee-id="goal.ownerId" :label="t('goals.owner')" @pick="(id) => id && update({ ownerId: id })" /></dd>
      <dt class="text-sm opacity-60">{{ t('goals.period') }}</dt>
      <dd><OvInlineText :value="goal.timePeriod" :label="t('goals.period')" @commit="(v) => update({ timePeriod: v })" /></dd>
      <dt class="text-sm opacity-60">{{ t('goals.team') }}</dt>
      <dd>
        <OvSelect
          :model-value="goal.teamId ?? ''"
          size="sm"
          :label="t('goals.team')"
          :options="teams"
          @update:model-value="(v) => update({ teamId: v })"
        />
      </dd>
      <dt class="text-sm opacity-60">{{ t('goals.parent') }}</dt>
      <dd>
        <OvSelect
          :model-value="goal.parentId ?? ''"
          size="sm"
          :label="t('goals.parent')"
          :options="parents"
          @update:model-value="(v) => update({ parentId: v })"
        />
      </dd>
      <dt class="text-sm opacity-60">{{ t('goals.descriptionLabel') }}</dt>
      <dd>
        <OvTextarea
          v-model="description"
          variant="plain"
          autogrow
          :aria-label="t('goals.descriptionLabel')"
          :placeholder="t('goals.descriptionPlaceholder')"
          @blur="description !== goal.description && update({ description })"
        />
      </dd>
    </dl>

    <GoalMetric :ctx="ctx" :goal="goal" />
    <GoalLinks :ctx="ctx" :goal="goal" />

    <section class="flex flex-col gap-2">
      <header class="flex items-center justify-between">
        <h2 class="font-semibold">{{ t('goals.subGoals') }}</h2>
        <OvButton size="sm" variant="ghost" @click="addSubGoal"><OvIcon name="add" />{{ t('goals.addSubGoal') }}</OvButton>
      </header>
      <p v-if="!subs.length" class="text-sm opacity-60">{{ t('goals.noSubGoals') }}</p>
      <ul v-else class="divide-y divide-base-300 rounded-box border border-base-300">
        <GoalRow v-for="g in subs" :key="g.id" :ctx="ctx" :goal="g" />
      </ul>
      <div v-if="subs.length && goal.metric.source === 'subgoals'" class="flex flex-wrap gap-3">
        <label v-for="g in subs" :key="g.id" class="flex items-center gap-2 text-xs">
          {{ t('goals.weightOf', { name: g.name }) }}
          <OvInput
            :model-value="weightOf(goal, g.id)"
            type="number"
            size="sm"
            min="0"
            class="w-20"
            @change="(e: Event) => update({ weights: { [g.id]: Number((e.target as HTMLInputElement).value) || 0 } })"
          />
        </label>
      </div>
    </section>

    <GoalStatus :ctx="ctx" :goal="goal" />

    <section class="flex flex-col gap-3">
      <ActivityFeed :target="{ type: 'goal', id: goal.id }" />
      <OvTextarea
        v-model="comment"
        :rows="2"
        :aria-label="t('goals.comment')"
        :placeholder="t('goals.commentPlaceholder')"
        @keydown.ctrl.enter="postComment"
      />
      <OvButton size="sm" variant="primary" class="self-end" :disabled="!comment.trim()" @click="postComment">{{
        t('goals.postComment')
      }}</OvButton>
    </section>
  </article>
</template>
