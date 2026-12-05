<script setup lang="ts">
import { useClipboard } from '@vueuse/core';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { OvAvatar, OvButton, OvDialog, OvIcon, OvIconButton, OvSegmentedControl } from '@/shared/ui';
import AssigneePicker from '@/task/AssigneePicker.vue';
import type { Project } from '@/workspace/types';
import { useWorkspaceStore } from '@/workspace/workspaceStore';

/** "Share" of a project: who can see it, its members (add, remove; the owner stays) and a link to it. */
const open = defineModel<boolean>('open', { required: true });
const { project } = defineProps<{ project: Project }>();
const { t } = useI18n();
const { run } = useServices();
const store = useWorkspaceStore();
const { copy, copied } = useClipboard({ copiedDuring: 2000 });

type Privacy = 'public' | 'team' | 'private';
const privacy = computed({
  get: () => (project.privacy ?? 'public') as Privacy,
  set: (value: Privacy) => void run('project.update', { id: project.id, privacy: value }),
});
const privacyOptions = computed(() =>
  (['public', 'team', 'private'] as const).map((value) => ({ value, label: t(`project.privacyOptions.${value}`) })),
);
const members = computed(() => project.memberIds.map((id) => store.ws.users[id]).filter((u) => !!u));
/** A link to the project in this app (it opens where Ovaro has the project). */
const link = computed(() => `${window.location.origin}/projects/${project.id}`);
const add = (userId: string | null) => userId && void run('project.setMembers', { id: project.id, add: [userId] });
</script>

<template>
  <OvDialog v-model:open="open" :label="t('project.shareTitle', { name: project.name })" :close-label="t('project.close')">
    <div class="flex items-center gap-2 border-b border-base-300 px-5 py-3">
      <h2 class="flex-1 font-semibold">{{ t('project.shareTitle', { name: project.name }) }}</h2>
      <OvIconButton size="sm" :label="t('project.close')" @click="open = false"><OvIcon name="close" /></OvIconButton>
    </div>
    <div class="flex flex-col gap-5 px-5 py-4" data-testid="project-share">
      <section class="flex flex-col gap-2">
        <h3 class="font-medium">{{ t('project.privacy') }}</h3>
        <OvSegmentedControl v-model="privacy" :options="privacyOptions" :label="t('project.privacy')" test-id-prefix="privacy" />
      </section>
      <section class="flex flex-col gap-2">
        <h3 class="font-medium">{{ t('project.members') }}</h3>
        <ul class="flex flex-col">
          <li v-for="m in members" :key="m!.id" class="group flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-base-200">
            <OvAvatar :name="m!.name" :color="m!.color" size="sm" />
            <span class="min-w-0 flex-1 truncate">{{ m!.name }}</span>
            <span v-if="m!.id === project.ownerId" class="text-xs opacity-60">{{ t('project.owner') }}</span>
            <OvIconButton
              v-else
              size="xs"
              class="opacity-0 group-hover:opacity-100 focus:opacity-100"
              :label="t('project.removeMember', { name: m!.name })"
              @click="run('project.setMembers', { id: project.id, remove: [m!.id] })"
              ><OvIcon name="close"
            /></OvIconButton>
          </li>
        </ul>
        <AssigneePicker :label="t('project.addMember')" :exclude="project.memberIds" @pick="add">
          <template #trigger="{ toggle }">
            <OvButton
              variant="bare"
              class="flex items-center gap-2 self-start rounded-md px-2 py-1.5 text-sm opacity-70 hover:bg-base-200 hover:opacity-100"
              data-testid="project-add-member"
              @click.stop="toggle"
              ><OvIcon name="add" :size="14" />{{ t('project.addMember') }}</OvButton
            >
          </template>
        </AssigneePicker>
      </section>
      <div class="flex flex-wrap items-center gap-2 border-t border-base-300 pt-4">
        <OvButton size="sm" data-testid="project-copy-link" @click="copy(link)">
          <OvIcon :name="copied ? 'check' : 'link'" />{{ copied ? t('project.linkCopied') : t('project.copyLink') }}
        </OvButton>
        <p class="basis-full text-xs opacity-60">{{ t('project.shareNote') }}</p>
      </div>
    </div>
  </OvDialog>
</template>
