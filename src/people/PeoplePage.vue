<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { useServices } from '@/app/services';
import { OvAvatar, OvButton, OvCard, OvIcon, OvInlineText, OvInput } from '@/shared/ui';
import DueLabel from '@/task/DueLabel.vue';
import { assignedTo, taskProjects } from '@/workspace/queries';
import { useWorkspaceStore } from '@/workspace/workspaceStore';

/**
 * People of the workspace (local profiles until sync comes, MASTERPLAN P13): the list with "invite" (add a person),
 * and a profile page per person with their open tasks and projects.
 */
const { t } = useI18n();
const { run } = useServices();
const route = useRoute();
const store = useWorkspaceStore();
const name = shallowRef('');
const email = shallowRef('');

const id = computed(() => (route.params.id ? String(route.params.id) : undefined));
const person = computed(() => (id.value ? store.ws.users[id.value] : undefined));
const people = computed(() => Object.values(store.ws.users).sort((a, b) => a.name.localeCompare(b.name)));
const tasks = computed(() => (person.value ? assignedTo(store.ws, person.value.id) : []));
const projects = computed(() =>
  person.value ? Object.values(store.ws.projects).filter((p) => p.kind === 'project' && p.memberIds.includes(person.value!.id)) : [],
);

async function invite() {
  if (!name.value.trim()) {
    return;
  }
  await run('user.create', { name: name.value, email: email.value });
  name.value = '';
  email.value = '';
}
</script>

<template>
  <section v-if="person" class="mx-auto max-w-4xl px-6 py-6">
    <div class="flex items-center gap-4">
      <OvAvatar :name="person.name" :color="person.color" size="xl" />
      <div class="min-w-0 flex-1">
        <OvInlineText
          size="xl"
          :value="person.name"
          :label="t('people.name')"
          @commit="(v) => run('user.update', { id: person!.id, name: v })"
        />
        <OvInlineText
          :value="person.title ?? ''"
          :placeholder="t('people.titlePlaceholder')"
          :label="t('people.title')"
          @commit="(v) => run('user.update', { id: person!.id, title: v })"
        />
        <p class="px-1.5 text-sm opacity-60">{{ person.email }}</p>
      </div>
    </div>
    <div class="mt-6 grid gap-4 md:grid-cols-2">
      <OvCard>
        <h2 class="font-semibold">{{ t('people.openTasks') }}</h2>
        <ul class="flex flex-col">
          <li v-for="task in tasks.slice(0, 15)" :key="task.id">
            <OvButton
              variant="bare"
              class="flex w-full items-center gap-2 rounded px-1 py-1 text-left text-sm hover:bg-base-200"
              @click="run('task.open', { id: task.id })"
            >
              <OvIcon name="circle" :size="14" class="opacity-50" />
              <span class="flex-1 truncate">{{ task.name }}</span>
              <span class="max-w-28 truncate text-xs opacity-50">{{ taskProjects(store.ws, task)[0]?.name }}</span>
              <DueLabel :due="task.dueOn" />
            </OvButton>
          </li>
          <li v-if="!tasks.length" class="text-sm opacity-60">{{ t('people.noTasks') }}</li>
        </ul>
      </OvCard>
      <OvCard>
        <h2 class="font-semibold">{{ t('nav.projects') }}</h2>
        <OvButton
          v-for="p in projects"
          :key="p.id"
          variant="bare"
          :to="`/projects/${p.id}`"
          class="rounded px-1 py-1 text-sm hover:bg-base-200"
          >{{ p.name }}</OvButton
        >
      </OvCard>
    </div>
  </section>
  <section v-else class="mx-auto max-w-4xl px-6 py-6">
    <h1 class="mb-4 font-display text-2xl font-semibold">{{ t('nav.people') }}</h1>
    <form class="mb-6 flex flex-wrap items-end gap-2" @submit.prevent="invite">
      <label class="flex flex-col gap-1 text-sm"
        >{{ t('people.name') }}<OvInput v-model="name" size="sm" data-testid="invite-name"
      /></label>
      <label class="flex flex-col gap-1 text-sm">{{ t('people.email') }}<OvInput v-model="email" type="email" size="sm" /></label>
      <OvButton variant="primary" size="sm" data-testid="invite-add" @click="invite"
        ><OvIcon name="user-add" />{{ t('people.invite') }}</OvButton
      >
    </form>
    <p class="mb-4 text-xs opacity-60">{{ t('people.localNote') }}</p>
    <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <li v-for="u in people" :key="u.id">
        <OvButton
          variant="bare"
          :to="`/people/${u.id}`"
          class="flex items-center gap-3 rounded-box border border-base-300 p-3 hover:bg-base-200"
        >
          <OvAvatar :name="u.name" :color="u.color" size="lg" />
          <span class="min-w-0">
            <span class="block truncate font-medium">{{ u.name }}</span>
            <span class="block truncate text-xs opacity-60">{{ u.title ?? u.email }}</span>
          </span>
        </OvButton>
      </li>
    </ul>
  </section>
</template>
