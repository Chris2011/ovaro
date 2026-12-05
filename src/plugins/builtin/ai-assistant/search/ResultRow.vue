<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { OvBadge, OvButton } from '@/shared/ui';
import { formatCount } from '../format';
import { paramClass, type HfModel } from './hfSearch';

/** One search result: size, name, maker, marks, downloads, likes, date, licence. A click opens its files. */
const { model, open, installed } = defineProps<{ model: HfModel; open: boolean; installed: boolean }>();
const emit = defineEmits<{ toggle: [] }>();
const { t, n, locale } = useI18n();

const TONES = { fast: 'success', mid: 'neutral', slow: 'error' } as const;
const day = (time: number) => new Date(time).toLocaleDateString(locale.value, { day: 'numeric', month: 'short', year: 'numeric' });
</script>

<template>
  <OvButton
    variant="bare"
    class="flex w-full items-start gap-2 px-3 py-2 text-start hover:bg-base-200"
    :aria-expanded="open"
    data-testid="ai-search-result"
    @click="emit('toggle')"
  >
    <span class="w-3" aria-hidden="true">{{ open ? '▾' : '▸' }}</span>
    <span class="min-w-0 grow">
      <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
        <OvBadge v-if="model.params" :tone="TONES[paramClass(model.active ?? model.params)]" :title="t('ai-assistant.search.paramsTitle')">
          {{ n(model.params) }}B<template v-if="model.active"> · A{{ n(model.active) }}B</template>
        </OvBadge>
        <span class="font-semibold">{{ model.id.split('/')[1] }}</span>
        <span class="text-sm opacity-70">{{ t('ai-assistant.search.by', { author: model.author }) }}</span>
        <OvBadge v-if="model.official" tone="success" :title="t('ai-assistant.search.officialTitle')">{{
          t('ai-assistant.search.official')
        }}</OvBadge>
        <OvBadge v-if="!model.chat" tone="error" :title="t('ai-assistant.search.notChatTitle')">{{
          t('ai-assistant.search.notChat')
        }}</OvBadge>
        <OvBadge v-if="model.gated" :title="t('ai-assistant.search.gatedTitle')">{{ t('ai-assistant.search.gated') }}</OvBadge>
      </span>
      <span class="mt-1 flex flex-wrap gap-x-3 text-xs opacity-70">
        <span :title="t('ai-assistant.search.downloadsTitle')">⬇ {{ formatCount(n, model.downloads) }}</span>
        <span :title="t('ai-assistant.search.likesTitle')">♥ {{ formatCount(n, model.likes) }}</span>
        <span v-if="model.updated">{{ day(model.updated) }}</span>
        <span v-if="model.license">{{ model.license }}</span>
        <span v-if="installed" class="font-semibold text-success">{{ t('ai-assistant.wizard.installed') }}</span>
      </span>
    </span>
  </OvButton>
</template>
