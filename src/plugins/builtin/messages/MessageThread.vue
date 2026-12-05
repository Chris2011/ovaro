<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { ActivityFeed, MentionTextarea, type PluginContext, type Project, type Workspace } from '@/plugin-api';
import { OvAvatar, OvButton, OvIcon, OvIconButton, OvMarkdown } from '@/shared/ui';
import type { LikedMessage } from './index';

/** One message: text, likes, comments with a reply box, "convert to task" and delete. */
const { ctx, project, message } = defineProps<{ ctx: PluginContext; project: Project; message: LikedMessage }>();
const { t, locale } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const author = computed(() => ws.value.users[message.authorId]);
const likes = computed(() => message.likes ?? []);
const liked = computed(() => likes.value.includes(ws.value.meId));
const comments = computed(
  () =>
    Object.values(ws.value.stories).filter((s) => s.kind === 'comment' && s.target.type === 'message' && s.target.id === message.id).length,
);
const open = shallowRef(false);
const reply = shallowRef('');
const date = computed(() =>
  new Date(message.createdAt).toLocaleString(locale.value, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
);

async function send() {
  if (!reply.value.trim()) {
    return;
  }
  const result = await ctx.commands.execute('comment.add', { targetType: 'message', targetId: message.id, text: reply.value });
  if (result.ok) {
    reply.value = '';
  }
}

async function toTask() {
  const result = await ctx.commands.execute<string>('task.create', { name: message.title, projectId: project.id, notes: message.text });
  if (result.ok) {
    await ctx.ui.openTask(result.value);
  } else {
    ctx.ui.toast({ kind: 'error', text: result.error.message });
  }
}
</script>

<template>
  <article class="rounded-box border border-base-300 p-5" :aria-labelledby="`message-${message.id}`" :data-testid="`message-${message.id}`">
    <header class="flex items-start gap-3">
      <OvAvatar :name="author?.name" :color="author?.color" size="md" />
      <div class="min-w-0 flex-1">
        <h2 :id="`message-${message.id}`" class="font-semibold">{{ message.title }}</h2>
        <p class="text-xs opacity-60">{{ author?.name }} · {{ date }}</p>
      </div>
      <OvIconButton size="sm" :label="t('messages.toTask')" @click="toTask"><OvIcon name="check-circle" /></OvIconButton>
      <OvIconButton size="sm" :label="t('messages.delete')" @click="ctx.commands.execute('message.delete', { id: message.id })"
        ><OvIcon name="delete"
      /></OvIconButton>
    </header>
    <OvMarkdown v-if="message.text" :text="message.text" class="mt-3 text-sm" />
    <footer class="mt-3 flex items-center gap-2">
      <OvButton variant="ghost" size="sm" :aria-pressed="liked" @click="ctx.commands.execute('message.like', { id: message.id })">
        <OvIcon name="like" :class="liked ? 'text-primary' : ''" />{{ likes.length || ''
        }}<span class="sr-only">{{ t('messages.like') }}</span>
      </OvButton>
      <OvButton variant="ghost" size="sm" :aria-expanded="open" @click="open = !open">
        <OvIcon name="comment" />{{ t('messages.comments', { n: comments }) }}
      </OvButton>
    </footer>
    <div v-if="open" class="mt-3 flex flex-col gap-3 border-t border-base-300 pt-3">
      <ActivityFeed :target="{ type: 'message', id: message.id }" />
      <MentionTextarea
        v-model="reply"
        :label="t('messages.reply')"
        :placeholder="t('messages.replyPlaceholder')"
        :rows="2"
        @submit="send"
      />
      <OvButton variant="primary" size="sm" class="self-end" :disabled="!reply.trim()" @click="send"
        ><OvIcon name="send" />{{ t('messages.send') }}</OvButton
      >
    </div>
  </article>
</template>
