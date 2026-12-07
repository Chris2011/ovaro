<script setup lang="ts">
import { computed, nextTick, onMounted, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import type { PluginContext } from '@/plugin-api';
import { OvCard, OvInput, OvPageHeader } from '@/shared/ui';

/**
 * Every question and answer from all plugins, grouped by plugin (the general ones first) and searchable. An answer opens
 * on a click; a link with `#<id>` opens that one.
 */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const { t } = useI18n();
const route = useRoute();
const query = shallowRef('');

const groups = computed(() => {
  const q = query.value.trim().toLowerCase();
  const entries = ctx.help
    .faq()
    .map((entry) => ({
      ...entry,
      question: t(entry.question),
      answer: t(entry.answer),
      area: entry.pluginId === 'guide' ? t('faq.page.general') : t(entry.pluginName),
    }))
    .filter((entry) => !q || `${entry.question} ${entry.answer}`.toLowerCase().includes(q));
  const areas = new Map<string, typeof entries>();
  for (const entry of entries) {
    areas.set(entry.area, [...(areas.get(entry.area) ?? []), entry]);
  }
  const own = t('faq.page.general');
  return [...areas]
    .map(([area, items]) => ({ area, items }))
    .sort((a, b) => Number(b.area === own) - Number(a.area === own) || a.area.localeCompare(b.area));
});
/** A search opens every answer that matches; a link opens its own. */
const opened = (id: string) => !!query.value.trim() || route.hash === `#${id}`;
// the router does not scroll to anchors: a link to a question scrolls there itself
onMounted(() => nextTick(() => route.hash && document.getElementById(decodeURIComponent(route.hash.slice(1)))?.scrollIntoView()));
</script>

<template>
  <section data-testid="faq">
    <OvPageHeader :title="t('faq.page.title')" :subtitle="t('faq.page.subtitle')" />
    <OvInput
      v-model="query"
      type="search"
      class="mb-6 max-w-md"
      :placeholder="t('faq.page.search')"
      :aria-label="t('faq.page.search')"
      data-testid="faq-search"
    />
    <div class="space-y-6">
      <section v-for="group in groups" :key="group.area" class="space-y-2">
        <h2 class="font-display text-lg font-semibold">{{ group.area }}</h2>
        <OvCard v-for="entry in group.items" :id="entry.id" :key="entry.id" class="scroll-mt-20">
          <details :open="opened(entry.id)" data-testid="faq-entry">
            <summary class="cursor-pointer font-medium">{{ entry.question }}</summary>
            <p class="mt-2 whitespace-pre-line opacity-80">{{ entry.answer }}</p>
          </details>
        </OvCard>
      </section>
    </div>
    <p v-if="!groups.length" class="opacity-70">{{ t('faq.page.empty') }}</p>
  </section>
</template>
