<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { OvAvatar, OvButton, OvIcon, OvInput, OvPopover } from '@/shared/ui';
import { useWorkspaceStore } from '@/workspace/workspaceStore';

/** The avatar at the bottom of the rail: profile, workspace switcher, new (empty) workspace, settings, sign out. */
const { t } = useI18n();
const { run, session } = useServices();
const store = useWorkspaceStore();
const open = shallowRef(false);
const me = computed(() => store.ws.users[store.ws.meId]);
const creating = shallowRef(false);
const newName = shallowRef('');

async function switchTo(id: string) {
  open.value = false;
  await run('workspace.open', { id });
}
async function create() {
  const name = newName.value.trim() || t('workspace.defaultName');
  open.value = false;
  creating.value = false;
  newName.value = '';
  await run('workspace.create', { name });
}
</script>

<template>
  <OvPopover v-model:open="open" :width="280" :label="t('profile.menu')">
    <template #trigger="{ toggle }">
      <OvButton
        variant="bare"
        class="rounded-full"
        :aria-label="t('profile.menu')"
        data-testid="profile-menu"
        @click="
          toggle();
          session.refreshList();
        "
      >
        <OvAvatar :name="me?.name" :color="me?.color" size="md" />
      </OvButton>
    </template>
    <div class="flex items-center gap-3 border-b border-base-300 p-3">
      <OvAvatar :name="me?.name" :color="me?.color" size="lg" />
      <div class="min-w-0">
        <p class="truncate font-medium">{{ me?.name }}</p>
        <p class="truncate text-xs opacity-60">{{ me?.email }}</p>
      </div>
    </div>
    <p class="px-3 pt-2 pb-1 text-xs font-semibold uppercase opacity-60">{{ t('workspace.switch') }}</p>
    <OvButton
      v-for="item in session.list.value"
      :key="item.id"
      variant="bare"
      class="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-left hover:bg-base-200"
      :data-testid="`workspace-${item.id}`"
      @click="switchTo(item.id)"
    >
      <OvIcon :name="item.id === store.ws.id ? 'check' : 'circle'" :class="item.id === store.ws.id ? 'text-primary' : 'opacity-0'" />
      <span class="truncate">{{ item.name }}</span>
    </OvButton>
    <div v-if="creating" class="flex flex-col gap-2 p-2">
      <OvInput
        v-model="newName"
        size="sm"
        :placeholder="t('workspace.namePlaceholder')"
        :aria-label="t('workspace.name')"
        @keydown.enter="create()"
      />
      <div class="flex gap-2">
        <OvButton size="sm" variant="primary" data-testid="workspace-create-empty" @click="create()">{{
          t('workspace.createEmpty')
        }}</OvButton>
      </div>
    </div>
    <OvButton
      v-else
      variant="bare"
      class="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-left hover:bg-base-200"
      data-testid="workspace-new"
      @click="creating = true"
    >
      <OvIcon name="add" />{{ t('workspace.new') }}
    </OvButton>
    <div class="mt-1 border-t border-base-300 pt-1">
      <OvButton
        variant="bare"
        class="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-left hover:bg-base-200"
        :to="`/people/${store.ws.meId}`"
        @click="open = false"
      >
        <OvIcon name="user" />{{ t('profile.view') }}
      </OvButton>
      <OvButton
        variant="bare"
        class="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-left hover:bg-base-200"
        to="/settings"
        @click="open = false"
      >
        <OvIcon name="settings" />{{ t('nav.settings') }}
      </OvButton>
      <OvButton
        variant="bare"
        class="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-left hover:bg-base-200"
        data-testid="sign-out"
        @click="run('account.signOut')"
      >
        <OvIcon name="logout" />{{ t('sync.signOut') }}
      </OvButton>
    </div>
  </OvPopover>
</template>
