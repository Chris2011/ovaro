<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { OvAvatar, OvButton, OvIcon, OvInput, OvPopover } from '@/shared/ui';
import { useWorkspaceStore } from '@/workspace/workspaceStore';

/**
 * Picks a person (or nobody): a popover with a search field and the people of the workspace, me first.
 * `compact` shows only the avatar (list rows, cards); otherwise avatar and name. The `trigger` slot replaces the button;
 * `exclude` leaves people out (e.g. who is already a member).
 */
const {
  assigneeId,
  compact = false,
  label,
  exclude = [],
} = defineProps<{ assigneeId?: string; compact?: boolean; label?: string; exclude?: string[] }>();
const emit = defineEmits<{ pick: [userId: string | null] }>();
const { t } = useI18n();
const store = useWorkspaceStore();
const open = shallowRef(false);
const query = shallowRef('');

const user = computed(() => (assigneeId ? store.ws.users[assigneeId] : undefined));
const people = computed(() => {
  const q = query.value.trim().toLowerCase();
  return Object.values(store.ws.users)
    .filter((u) => !exclude.includes(u.id) && (!q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)))
    .sort((a, b) => (a.id === store.ws.meId ? -1 : b.id === store.ws.meId ? 1 : a.name.localeCompare(b.name)));
});

function pick(id: string | null) {
  open.value = false;
  query.value = '';
  emit('pick', id);
}
</script>

<template>
  <OvPopover v-model:open="open" :width="260" :label="label ?? t('task.assignee')">
    <template #trigger="{ toggle }">
      <slot name="trigger" :toggle="toggle">
        <OvButton
          variant="bare"
          class="flex min-w-0 items-center gap-2 rounded-md px-1 py-0.5 hover:bg-base-200"
          :aria-label="`${label ?? t('task.assignee')}: ${user?.name ?? t('task.noAssignee')}`"
          data-field="assignee"
          data-testid="assignee-picker"
          @click.stop="toggle"
        >
          <OvAvatar :name="user?.name" :color="user?.color" size="sm" />
          <span v-if="!compact" class="truncate text-sm" :class="{ 'opacity-60': !user }">{{ user?.name ?? t('task.noAssignee') }}</span>
        </OvButton>
      </slot>
    </template>
    <div class="p-1">
      <OvInput
        v-model="query"
        size="sm"
        :placeholder="t('task.searchPeople')"
        :aria-label="t('task.searchPeople')"
        @keydown.enter.prevent="people[0] && pick(people[0].id)"
      />
    </div>
    <OvButton
      v-for="u in people"
      :key="u.id"
      variant="bare"
      class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-base-200"
      :data-testid="`pick-user-${u.id}`"
      @click="pick(u.id)"
    >
      <OvAvatar :name="u.name" :color="u.color" size="sm" />
      <span class="min-w-0 flex-1">
        <span class="block truncate"
          >{{ u.name }}<span v-if="u.id === store.ws.meId" class="opacity-60"> ({{ t('task.me') }})</span></span
        >
        <span class="block truncate text-xs opacity-60">{{ u.title ?? u.email }}</span>
      </span>
      <OvIcon v-if="u.id === assigneeId" name="check" class="text-primary" />
    </OvButton>
    <p v-if="!people.length" class="px-3 py-1.5 text-xs opacity-60">{{ t('task.nobodyFound') }}</p>
    <OvButton
      v-if="assigneeId"
      variant="bare"
      class="mt-1 flex w-full items-center gap-2 rounded-md border-t border-base-300 px-2 py-1.5 text-left hover:bg-base-200"
      @click="pick(null)"
    >
      <OvIcon name="close" />{{ t('task.unassign') }}
    </OvButton>
  </OvPopover>
</template>
