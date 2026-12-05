<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Notification, PluginContext, Workspace } from '@/plugin-api';
import { markdownToText, OvAvatar, OvButton, OvIcon, OvIconButton } from '@/shared/ui';
import { canOpen, openTarget, targetName } from './targets';

/** One notification in the list: who did what on which target, with read / bookmark / archive actions. */
const { ctx, notification, selected = false } = defineProps<{ ctx: PluginContext; notification: Notification; selected?: boolean }>();
const emit = defineEmits<{ select: []; toggleRead: []; bookmark: []; archive: [] }>();
const { t, locale } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const actor = computed(() => (notification.actorId ? ws.value.users[notification.actorId] : undefined));
const name = computed(() => targetName(ws.value, notification.target) ?? t('inbox.deleted'));
const time = computed(() => new Date(notification.createdAt).toLocaleTimeString(locale.value, { hour: '2-digit', minute: '2-digit' }));
const excerpt = computed(() =>
  notification.text && notification.kind !== 'due-soon' && notification.kind !== 'approval' ? markdownToText(notification.text) : '',
);
</script>

<template>
  <li class="group flex gap-3 rounded-lg px-2 py-2.5" :class="selected ? 'bg-base-200' : 'hover:bg-base-200/60'" @click="emit('select')">
    <span class="mt-1 size-2 shrink-0 rounded-full" :class="notification.read ? '' : 'bg-primary'" aria-hidden="true" />
    <OvAvatar v-if="actor" :name="actor.name" :color="actor.color" size="md" />
    <span v-else class="grid size-8 shrink-0 place-items-center rounded-full bg-base-200"><OvIcon name="bell" :size="16" /></span>
    <div class="min-w-0 flex-1">
      <OvButton
        variant="bare"
        class="block w-full truncate text-left text-sm focus-visible:outline-2 focus-visible:outline-primary"
        :class="notification.read ? '' : 'font-semibold'"
        :data-nid="notification.id"
        :aria-current="selected ? 'true' : undefined"
        @click.stop="emit('select')"
      >
        <span v-if="actor">{{ actor.name }} </span
        >{{ t(`inbox.kinds.${notification.kind}`, { status: t(`approval.status.${notification.text ?? 'pending'}`) }) }}
        <span class="ml-1 text-xs font-normal opacity-60">{{ time }}</span>
      </OvButton>
      <OvButton
        variant="bare"
        class="block max-w-full truncate text-left text-sm text-primary hover:underline disabled:text-base-content/50 disabled:no-underline"
        :disabled="!canOpen(ws, notification.target)"
        @click.stop="openTarget(ctx, ws, notification.target)"
      >
        {{ name }}
      </OvButton>
      <p v-if="excerpt" class="line-clamp-2 text-sm opacity-70">{{ excerpt }}</p>
    </div>
    <div class="flex shrink-0 items-start group-hover:opacity-100 focus-within:opacity-100" :class="selected ? '' : 'opacity-0'">
      <OvIconButton size="xs" :label="notification.read ? t('inbox.markUnread') : t('inbox.markRead')" @click.stop="emit('toggleRead')">
        <OvIcon :name="notification.read ? 'circle-dot' : 'check'" />
      </OvIconButton>
      <OvIconButton size="xs" :label="notification.bookmarked ? t('inbox.unbookmark') : t('inbox.bookmark')" @click.stop="emit('bookmark')">
        <OvIcon name="bookmark" :class="notification.bookmarked ? 'text-primary' : ''" />
      </OvIconButton>
      <OvIconButton size="xs" :label="notification.archived ? t('inbox.unarchive') : t('inbox.archive')" @click.stop="emit('archive')">
        <OvIcon name="archive" />
      </OvIconButton>
    </div>
  </li>
</template>
