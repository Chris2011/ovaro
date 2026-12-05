<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { useServices } from '@/app/services';
import { OvAvatar, OvButton, OvCard, OvColorDot, OvEmpty, OvInlineText } from '@/shared/ui';
import { useWorkspaceStore } from '@/workspace/workspaceStore';

/** A team: name, description, members and its projects. */
const { t } = useI18n();
const { run } = useServices();
const route = useRoute();
const store = useWorkspaceStore();
const team = computed(() => store.ws.teams[String(route.params.id)]);
const members = computed(() => (team.value?.memberIds ?? []).map((id) => store.ws.users[id]).filter((u) => !!u));
const others = computed(() => Object.values(store.ws.users).filter((u) => !team.value?.memberIds.includes(u.id)));
const projects = computed(() => Object.values(store.ws.projects).filter((p) => p.kind === 'project' && p.teamId === team.value?.id));
</script>

<template>
  <section v-if="team" class="mx-auto max-w-4xl px-6 py-6">
    <OvInlineText size="xl" :value="team.name" :label="t('teams.name')" @commit="(name) => run('team.update', { id: team!.id, name })" />
    <OvInlineText
      :value="team.description"
      :placeholder="t('teams.descriptionPlaceholder')"
      :label="t('teams.description')"
      @commit="(description) => run('team.update', { id: team!.id, description })"
    />
    <div class="mt-6 grid gap-4 md:grid-cols-2">
      <OvCard>
        <h2 class="font-semibold">{{ t('teams.members') }}</h2>
        <div v-for="m in members" :key="m.id" class="flex items-center gap-2 text-sm">
          <OvAvatar :name="m.name" :color="m.color" size="sm" />{{ m.name }}
          <OvButton
            v-if="m.id !== store.ws.meId"
            variant="bare"
            class="ml-auto text-xs opacity-60 hover:opacity-100"
            @click="run('team.update', { id: team!.id, memberIds: team!.memberIds.filter((x) => x !== m.id) })"
            >{{ t('teams.remove') }}</OvButton
          >
        </div>
        <div v-if="others.length" class="mt-2 flex flex-wrap gap-1">
          <OvButton
            v-for="u in others"
            :key="u.id"
            size="xs"
            variant="ghost"
            @click="run('team.update', { id: team!.id, memberIds: [...team!.memberIds, u.id] })"
            >+ {{ u.name }}</OvButton
          >
        </div>
      </OvCard>
      <OvCard>
        <h2 class="font-semibold">{{ t('nav.projects') }}</h2>
        <OvButton
          v-for="p in projects"
          :key="p.id"
          variant="bare"
          :to="`/projects/${p.id}`"
          class="flex items-center gap-2 rounded px-1 py-1 text-sm hover:bg-base-200"
        >
          <OvColorDot :color="p.color" />{{ p.name }}
        </OvButton>
      </OvCard>
    </div>
  </section>
  <OvEmpty v-else icon="users" :title="t('teams.notFound')" />
</template>
