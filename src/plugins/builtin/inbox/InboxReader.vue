<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { DueLabel, MentionTextarea, type Notification, type PluginContext, type Workspace } from '@/plugin-api';
import { OvAvatar, OvButton, OvIcon, OvMarkdown } from '@/shared/ui';
import { canOpen, openTarget, targetName } from './targets';

/** The reading pane: what the notification is about, its latest comments and a reply box. */
const { ctx, notification } = defineProps<{ ctx: PluginContext; notification: Notification }>();
const { t, locale } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const target = computed(() => notification.target);
const name = computed(() => targetName(ws.value, target.value));
const task = computed(() => (target.value.type === 'task' ? ws.value.tasks[target.value.id] : undefined));
const message = computed(() => (target.value.type === 'message' ? ws.value.messages[target.value.id] : undefined));
const LATEST = 5;
const comments = computed(() =>
  Object.values(ws.value.stories)
    .filter((s) => s.kind === 'comment' && s.target.type === target.value.type && s.target.id === target.value.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(-LATEST),
);
const canReply = computed(() => name.value !== undefined && target.value.type !== 'team');
const when = (iso: string) =>
  new Date(iso).toLocaleString(locale.value, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const reply = shallowRef('');
async function send() {
  if (!reply.value.trim()) {
    return;
  }
  const result = await ctx.commands.execute('comment.add', { targetType: target.value.type, targetId: target.value.id, text: reply.value });
  if (result.ok) {
    reply.value = '';
  } else {
    ctx.ui.toast({ kind: 'error', text: result.error.message });
  }
}
</script>

<template>
  <article class="flex min-h-0 flex-col gap-4 overflow-auto rounded-box border border-base-300 p-5" :aria-label="t('inbox.readingPane')">
    <header>
      <OvButton
        variant="bare"
        class="text-left font-display text-xl font-semibold hover:underline disabled:no-underline"
        :disabled="!canOpen(ws, target)"
        @click="openTarget(ctx, ws, target)"
      >
        {{ name ?? t('inbox.deleted') }}
      </OvButton>
      <p v-if="task" class="mt-1 flex items-center gap-2 text-sm opacity-80">
        <OvIcon v-if="task.completed" name="check-circle" class="text-success" />
        <span v-if="task.assigneeId">{{ ws.users[task.assigneeId]?.name }}</span>
        <DueLabel :due="task.dueOn" :start="task.startOn" :completed="task.completed" />
      </p>
    </header>
    <OvMarkdown v-if="message" :text="message.text" class="text-sm" />
    <OvMarkdown v-else-if="notification.kind === 'status' && notification.text" :text="notification.text" class="text-sm" />

    <section v-if="comments.length" class="flex flex-col gap-3" :aria-label="t('inbox.latestComments')">
      <h3 class="text-sm font-semibold">{{ t('inbox.latestComments') }}</h3>
      <div v-for="c in comments" :key="c.id" class="flex gap-2.5">
        <OvAvatar :name="ws.users[c.authorId]?.name" :color="ws.users[c.authorId]?.color" size="md" />
        <div class="min-w-0 flex-1">
          <p class="text-sm">
            <strong class="font-medium">{{ ws.users[c.authorId]?.name }}</strong>
            <span class="ml-2 text-xs opacity-60">{{ when(c.createdAt) }}</span>
          </p>
          <OvMarkdown :text="c.text" class="text-sm" />
        </div>
      </div>
    </section>

    <div v-if="canReply" class="mt-auto flex flex-col gap-2">
      <MentionTextarea v-model="reply" :label="t('inbox.reply')" :placeholder="t('inbox.replyPlaceholder')" :rows="2" @submit="send" />
      <OvButton variant="primary" size="sm" class="self-end" :disabled="!reply.trim()" @click="send"
        ><OvIcon name="send" />{{ t('inbox.send') }}</OvButton
      >
    </div>
  </article>
</template>
