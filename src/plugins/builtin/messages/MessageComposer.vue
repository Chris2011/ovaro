<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { MentionTextarea, type PluginContext, type Project, type Workspace } from '@/plugin-api';
import { OvAvatar, OvButton, OvInput } from '@/shared/ui';

/** Writes a new message to the project members. */
const { ctx, project } = defineProps<{ ctx: PluginContext; project: Project }>();
const emit = defineEmits<{ done: [] }>();
const { t } = useI18n();
const ws = computed(() => ctx.workspace.get() as Workspace);
const title = shallowRef('');
const text = shallowRef('');
const recipients = computed(() =>
  [...new Set([project.ownerId, ...project.memberIds])]
    .filter((id) => id !== ws.value.meId)
    .map((id) => ws.value.users[id])
    .filter((u) => !!u),
);

async function post() {
  const result = await ctx.commands.execute('message.post', { projectId: project.id, title: title.value, text: text.value });
  if (result.ok) {
    emit('done');
  } else {
    ctx.ui.toast({ kind: 'error', text: result.error.message });
  }
}
</script>

<template>
  <form class="flex flex-col gap-3 rounded-box border border-base-300 p-4" :aria-label="t('messages.new')" @submit.prevent="post">
    <OvInput
      v-model="title"
      required
      autofocus
      :aria-label="t('messages.title')"
      :placeholder="t('messages.title')"
      data-testid="message-title"
    />
    <MentionTextarea v-model="text" :label="t('messages.text')" :placeholder="t('messages.textPlaceholder')" :rows="5" @submit="post" />
    <div class="flex flex-wrap items-center gap-2 text-sm">
      <span class="opacity-60">{{ t('messages.to') }}</span>
      <span v-if="!recipients.length" class="opacity-60">{{ t('messages.noRecipients') }}</span>
      <span v-for="u in recipients" :key="u.id" class="flex items-center gap-1"
        ><OvAvatar :name="u.name" :color="u.color" size="xs" />{{ u.name }}</span
      >
      <span class="flex-1" />
      <OvButton variant="ghost" size="sm" @click="emit('done')">{{ t('common.cancel') }}</OvButton>
      <OvButton variant="primary" size="sm" type="submit" :disabled="!title.trim()" data-testid="message-post">{{
        t('messages.post')
      }}</OvButton>
    </div>
  </form>
</template>
