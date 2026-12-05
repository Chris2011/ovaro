<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext, Project, Workspace } from '@/plugin-api';
import { OvAvatar, OvButton, OvIcon, OvIconButton, OvPopover } from '@/shared/ui';

/** Project roles: the owner and the members, with "Add member" and remove. */
const { ctx, project } = defineProps<{ ctx: PluginContext; project: Project }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const open = shallowRef(false);
const members = computed(() =>
  [project.ownerId, ...project.memberIds.filter((id) => id !== project.ownerId)].map((id) => ws.value.users[id]).filter((u) => !!u),
);
const others = computed(() => Object.values(ws.value.users).filter((u) => u.id !== project.ownerId && !project.memberIds.includes(u.id)));

function add(userId: string) {
  open.value = false;
  void ctx.commands.execute('project.setMembers', { id: project.id, add: [userId] });
}
const remove = (userId: string) => ctx.commands.execute('project.setMembers', { id: project.id, remove: [userId] });
</script>

<template>
  <section :aria-label="t('view-overview.roles')">
    <h2 class="mb-2 text-lg font-semibold">{{ t('view-overview.roles') }}</h2>
    <ul class="flex flex-col gap-1">
      <li v-for="u in members" :key="u.id" class="group flex items-center gap-2 rounded-md px-1 py-1">
        <OvAvatar :name="u.name" :color="u.color" size="md" />
        <span class="min-w-0 flex-1">
          <span class="block truncate text-sm">{{ u.name }}</span>
          <span class="block truncate text-xs opacity-60">{{
            u.id === project.ownerId ? t('view-overview.owner') : (u.title ?? t('view-overview.member'))
          }}</span>
        </span>
        <OvIconButton
          v-if="u.id !== project.ownerId"
          size="xs"
          class="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
          :label="t('view-overview.removeMember', { name: u.name })"
          @click="remove(u.id)"
        >
          <OvIcon name="close" />
        </OvIconButton>
      </li>
    </ul>
    <OvPopover v-if="others.length" v-model:open="open" :label="t('view-overview.addMember')">
      <template #trigger="{ toggle }">
        <OvButton variant="ghost" size="sm" class="mt-1" data-testid="overview-add-member" @click="toggle"
          ><OvIcon name="user-add" />{{ t('view-overview.addMember') }}</OvButton
        >
      </template>
      <OvButton
        v-for="u in others"
        :key="u.id"
        variant="bare"
        class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-base-200"
        @click="add(u.id)"
      >
        <OvAvatar :name="u.name" :color="u.color" size="sm" /><span class="truncate">{{ u.name }}</span>
      </OvButton>
    </OvPopover>
  </section>
</template>
