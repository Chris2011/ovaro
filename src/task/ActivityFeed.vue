<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useServices } from '@/app/services';
import { OvAvatar, OvButton, OvIcon, OvIconButton, OvMarkdown, OvSegmentedControl } from '@/shared/ui';
import type { Ref as TargetRef, Story } from '@/workspace/types';
import { useWorkspaceStore } from '@/workspace/workspaceStore';

/** Comments and history of a task (or another target), oldest first; pinned comments on top. */
const { target } = defineProps<{ target: TargetRef }>();
const { t, locale } = useI18n();
const { run } = useServices();
const store = useWorkspaceStore();
const filter = shallowRef<'comments' | 'all'>('all');

const stories = computed(() =>
  Object.values(store.ws.stories)
    .filter((s) => s.target.type === target.type && s.target.id === target.id && (filter.value === 'all' || s.kind === 'comment'))
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || a.createdAt.localeCompare(b.createdAt)),
);
const author = (s: Story) => store.ws.users[s.authorId];
const when = (iso: string) =>
  new Date(iso).toLocaleString(locale.value, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const activityText = (s: Story) => t(s.text, s.params ?? {});
</script>

<template>
  <section class="flex flex-col gap-3" :aria-label="t('task.activity')">
    <div class="flex items-center justify-between">
      <h3 class="text-sm font-semibold">{{ t('task.activity') }}</h3>
      <OvSegmentedControl
        v-model="filter"
        :label="t('task.activityFilter')"
        :options="[
          { value: 'all', label: t('task.allActivity') },
          { value: 'comments', label: t('task.commentsOnly') },
        ]"
      />
    </div>
    <template v-for="s in stories" :key="s.id">
      <div v-if="s.kind === 'activity'" class="flex items-center gap-2 pl-1 text-xs opacity-60">
        <OvIcon name="circle-dot" :size="10" />
        <span>
          <strong class="font-medium">{{ author(s)?.name }}</strong> {{ activityText(s) }} · {{ when(s.createdAt) }}
        </span>
      </div>
      <article v-else class="group flex gap-2.5" :data-testid="`comment-${s.id}`">
        <OvAvatar :name="author(s)?.name" :color="author(s)?.color" size="md" />
        <div class="min-w-0 flex-1">
          <p class="flex items-center gap-2 text-sm">
            <strong class="font-medium">{{ author(s)?.name }}</strong>
            <span class="text-xs opacity-60">{{ when(s.createdAt) }}</span>
            <OvIcon v-if="s.pinned" name="pin" :size="12" class="text-primary" />
          </p>
          <OvMarkdown :text="s.text" class="text-sm" />
          <div class="mt-1 flex items-center gap-1">
            <OvButton
              variant="bare"
              class="flex items-center gap-1 rounded px-1 text-xs hover:bg-base-200"
              :class="s.likes.includes(store.ws.meId) ? 'text-primary' : 'opacity-60'"
              @click="run('comment.like', { id: s.id })"
            >
              <OvIcon name="like" :size="13" />{{ s.likes.length || '' }}
            </OvButton>
            <OvIconButton
              size="xs"
              class="opacity-0 group-hover:opacity-100 focus:opacity-100"
              :label="s.pinned ? t('task.unpin') : t('task.pin')"
              @click="run('comment.pin', { id: s.id })"
              ><OvIcon name="pin"
            /></OvIconButton>
            <OvIconButton
              v-if="s.authorId === store.ws.meId"
              size="xs"
              class="opacity-0 group-hover:opacity-100 focus:opacity-100"
              :label="t('task.deleteComment')"
              @click="run('comment.delete', { id: s.id })"
            >
              <OvIcon name="delete" />
            </OvIconButton>
          </div>
        </div>
      </article>
    </template>
  </section>
</template>
