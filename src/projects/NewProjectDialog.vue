<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { useServices } from '@/app/services';
import { OvButton, OvChoiceCard, OvColorDot, OvDialog, OvInput, OvSelect } from '@/shared/ui';
import { COLORS } from '@/workspace/schema';
import type { Color } from '@/workspace/types';
import { useWorkspaceStore } from '@/workspace/workspaceStore';
import { newProjectOpen } from './projectPageCommands';
import { projectBlueprints } from './blueprints';

/** New project: name, team, colour, first view and a starting point (blank or a blueprint with sections). */
const { t } = useI18n();
const { run } = useServices();
const router = useRouter();
const store = useWorkspaceStore();
const name = shallowRef('');
const teamId = shallowRef('');
const color = shallowRef<Color>('blue');
const view = shallowRef<'list' | 'board' | 'timeline' | 'calendar'>('list');
const blueprint = shallowRef('blank');

watch(newProjectOpen, (open) => {
  if (open) {
    name.value = '';
    blueprint.value = 'blank';
    color.value = COLORS[Math.floor(Math.random() * COLORS.length)]!;
  }
});
const teams = computed(() => [
  { value: '', label: t('nav.noTeam') },
  ...Object.values(store.ws.teams).map((x) => ({ value: x.id, label: x.name })),
]);
const views = computed(() => (['list', 'board', 'timeline', 'calendar'] as const).map((v) => ({ value: v, label: t(`views.${v}`) })));

async function create() {
  if (!name.value.trim()) {
    return;
  }
  const bp = projectBlueprints.find((b) => b.id === blueprint.value);
  const r = await run<string>('project.create', {
    name: name.value,
    teamId: teamId.value || undefined,
    color: color.value,
    defaultView: bp?.view ?? view.value,
    sections: bp?.sections.map((s) => t(s)),
  });
  if (r.ok) {
    if (bp?.tasks) {
      for (const [sectionIndex, taskName] of bp.tasks) {
        const sectionId = store.ws.projects[r.value]!.sectionIds[sectionIndex];
        await run('task.create', { name: t(taskName), sectionId });
      }
    }
    newProjectOpen.value = false;
    await router.push(`/projects/${r.value}`);
  }
}
</script>

<template>
  <OvDialog v-model:open="newProjectOpen" :label="t('newProject.title')" :close-label="t('nav.close')">
    <form class="flex flex-col gap-4 p-6" data-testid="new-project" @submit.prevent="create">
      <h2 class="font-display text-xl">{{ t('newProject.title') }}</h2>
      <label class="flex flex-col gap-1 text-sm">
        {{ t('newProject.name') }}
        <OvInput v-if="newProjectOpen" v-model="name" autofocus data-testid="new-project-name" />
      </label>
      <div class="flex flex-wrap gap-4">
        <label class="flex flex-col gap-1 text-sm"
          >{{ t('newProject.team') }}<OvSelect v-model="teamId" :options="teams" :label="t('newProject.team')"
        /></label>
        <label class="flex flex-col gap-1 text-sm"
          >{{ t('newProject.view') }}<OvSelect v-model="view" :options="views" :label="t('newProject.view')"
        /></label>
      </div>
      <div class="flex flex-wrap gap-1.5" role="radiogroup" :aria-label="t('project.color')">
        <OvButton
          v-for="c in COLORS"
          :key="c"
          variant="bare"
          role="radio"
          :aria-checked="c === color"
          :aria-label="c"
          class="rounded-md p-0.5"
          :class="{ 'ring-2 ring-primary': c === color }"
          @click="color = c"
        >
          <OvColorDot :color="c" size="md" />
        </OvButton>
      </div>
      <fieldset>
        <legend class="mb-2 text-sm">{{ t('newProject.start') }}</legend>
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <OvChoiceCard
            v-for="bp in projectBlueprints"
            :key="bp.id"
            v-model="blueprint"
            name="blueprint"
            :value="bp.id"
            :title="t(bp.title)"
            :hint="t(bp.hint)"
            :data-testid="`blueprint-${bp.id}`"
          />
        </div>
      </fieldset>
      <div class="flex justify-end gap-2">
        <OvButton @click="newProjectOpen = false">{{ t('common.cancel') }}</OvButton>
        <OvButton variant="primary" :disabled="!name.trim()" data-testid="new-project-create" @click="create">{{
          t('newProject.create')
        }}</OvButton>
      </div>
    </form>
  </OvDialog>
</template>
