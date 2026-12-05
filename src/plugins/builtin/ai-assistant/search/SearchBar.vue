<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { OvButton, OvInput, OvSelect, OvToggle } from '@/shared/ui';
import type { HfSort } from './hfSearch';

/** Search text, sort order, quick searches and "small models only". */
const query = defineModel<string>('query', { required: true });
const sort = defineModel<HfSort>('sort', { required: true });
const smallOnly = defineModel<boolean>('smallOnly', { required: true });
const { t } = useI18n();

const SORTS = ['downloads', 'trendingScore', 'likes', 'lastModified'] as const;
const sortOptions = computed(() => SORTS.map((value) => ({ value, label: t(`ai-assistant.search.sort.${value}`) })));
/** `label`: an i18n key or a name; `small`: also only small models. */
const CHIPS = [
  { label: 'ai-assistant.search.chipSmall', query: 'qwen', small: true },
  { label: 'Qwen', query: 'qwen' },
  { label: 'Llama', query: 'llama' },
  { label: 'Gemma', query: 'gemma' },
  { label: 'Phi', query: 'phi' },
  { label: 'Mistral', query: 'mistral' },
];
const VARIANTS = { true: 'primary', false: 'outline' } as const;
function pick(chip: (typeof CHIPS)[number]): void {
  query.value = chip.query;
  smallOnly.value = !!chip.small;
}
</script>

<template>
  <div class="space-y-2">
    <div class="flex flex-wrap gap-2">
      <OvInput
        v-model="query"
        type="search"
        class="min-w-48 grow basis-0"
        spellcheck="false"
        :placeholder="t('ai-assistant.search.placeholder')"
        :aria-label="t('ai-assistant.search.placeholder')"
        data-testid="ai-search-query"
      />
      <OvSelect v-model="sort" class="w-auto" :options="sortOptions" :label="t('ai-assistant.search.sortLabel')" />
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <OvButton
        v-for="chip in CHIPS"
        :key="chip.label"
        size="xs"
        :variant="VARIANTS[`${query === chip.query && smallOnly === !!chip.small}`]"
        @click="pick(chip)"
      >
        {{ chip.label.includes('.') ? t(chip.label) : chip.label }}
      </OvButton>
      <span class="grow" />
      <OvToggle v-model="smallOnly" :label="t('ai-assistant.search.smallOnly')" :title="t('ai-assistant.search.smallTitle')" />
    </div>
  </div>
</template>
