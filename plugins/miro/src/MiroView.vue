<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useViewConfig, type PluginContext, type Project } from '@/plugin-api';
import { OvButton, OvIcon, OvInput } from '@/shared/ui';
import { boardId, boardUrl, embedUrl } from './board';

/** The "Miro board" tab: asks for the link of a board, then shows it. Who may open it, Miro decides in the frame. */
const { ctx, project } = defineProps<{ ctx: PluginContext; project: Project }>();
const { t } = useI18n();
const { config, update } = useViewConfig(ctx, () => project, 'miro', {});
const id = computed(() => boardId(String(config.value.options?.url ?? '')));
const link = shallowRef('');
const changing = shallowRef(false);
const invalid = shallowRef(false);

async function show() {
  const next = boardId(link.value);
  invalid.value = !next;
  if (next) {
    await update({ options: { url: boardUrl(next) } });
    link.value = '';
    changing.value = false;
  }
}
</script>

<template>
  <section class="flex h-full min-h-96 flex-col" data-testid="miro">
    <div v-if="id && !changing" class="flex flex-wrap items-center justify-end gap-2 px-4 py-2">
      <OvButton size="sm" variant="ghost" data-testid="miro-change" @click="changing = true"
        ><OvIcon name="link" />{{ t('miro.change') }}</OvButton
      >
      <OvButton size="sm" variant="ghost" :href="boardUrl(id)" target="_blank" rel="noopener noreferrer"
        ><OvIcon name="external" />{{ t('miro.open') }}</OvButton
      >
    </div>
    <iframe
      v-if="id && !changing"
      :key="id"
      :src="embedUrl(id)"
      :title="t('miro.frame', { project: project.name })"
      class="min-h-0 w-full flex-1 border-0"
      allow="fullscreen; clipboard-read; clipboard-write; storage-access"
      referrerpolicy="strict-origin-when-cross-origin"
      data-testid="miro-frame"
    />
    <form v-else class="mx-auto flex w-full max-w-xl flex-col gap-3 px-4 py-10" @submit.prevent="show">
      <h2 class="font-display text-lg">{{ t('miro.title') }}</h2>
      <p class="text-sm opacity-70">{{ t('miro.hint') }}</p>
      <div class="flex flex-wrap gap-2">
        <OvInput
          v-model="link"
          class="min-w-0 flex-1 basis-60"
          autocomplete="off"
          :aria-label="t('miro.link')"
          :aria-invalid="invalid"
          placeholder="https://miro.com/app/board/…"
          data-testid="miro-link"
        />
        <OvButton variant="primary" type="submit" :disabled="!link.trim()" data-testid="miro-show">{{ t('miro.show') }}</OvButton>
        <OvButton v-if="id" variant="ghost" @click="changing = false">{{ t('miro.cancel') }}</OvButton>
      </div>
      <p v-if="invalid" role="alert" class="text-sm text-error">{{ t('miro.invalid') }}</p>
    </form>
  </section>
</template>
