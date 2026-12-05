<script setup lang="ts">
import { onKeyStroke, useElementBounding, useWindowSize } from '@vueuse/core';
import { computed, nextTick, shallowRef, useId, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { useServices } from '@/app/services';
import { tr } from '@/shared/i18n/i18n';
import { OvButton, OvCard } from '@/shared/ui';
import { whenPresent } from './tours';

/**
 * Coach marks: the element a step points at is lit (the rest of the page is dimmed around it), a card next to
 * it explains it. Not modal – the page stays usable; Escape or "Skip" ends the tour. A step on another page (a guide)
 * opens that page first and waits for its element.
 */
const { tours } = useServices();
const { t } = useI18n();
const titleId = useId();
const card = useTemplateRef<HTMLElement>('card');
const route = useRoute();
const router = useRouter();

const CARD_WIDTH = 320;
const GAP = 12;

const step = computed(() => (tours.active.value ? tours.active.value.tour.steps[tours.active.value.index] : undefined));
const count = computed(() => ({ n: (tours.active.value?.index ?? 0) + 1, total: tours.active.value?.tour.steps.length ?? 0 }));
const last = computed(() => count.value.n === count.value.total);

const target = shallowRef<HTMLElement | null>(null);
const rect = useElementBounding(target);
const viewport = useWindowSize();

watch(
  step,
  async (s) => {
    if (s?.route && s.route !== route.path) {
      target.value = null;
      await router.push(s.route);
      await whenPresent(s.target);
      // the guide may have been closed or moved on meanwhile
      if (step.value !== s) {
        return;
      }
    }
    target.value = s?.target ? document.querySelector<HTMLElement>(s.target) : null;
    target.value?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    // a page just opened may still move its elements into place: measure again once it has
    requestAnimationFrame(() => rect.update());
    await nextTick();
    card.value?.focus();
  },
  { immediate: true },
);

/** Below the element if there is room, else above it; never off screen. Without an element: centred. */
const cardStyle = computed(() => {
  const width = Math.min(CARD_WIDTH, viewport.width.value - 32);
  if (!target.value) {
    return { top: '50%', left: '50%', width: `${width}px`, transform: 'translate(-50%, -50%)' };
  }
  const left = Math.min(Math.max(16, rect.left.value + rect.width.value / 2 - width / 2), viewport.width.value - width - 16);
  const roomBelow = viewport.height.value - rect.bottom.value > 220;
  return roomBelow
    ? { top: `${rect.bottom.value + GAP}px`, left: `${left}px`, width: `${width}px` }
    : { bottom: `${viewport.height.value - rect.top.value + GAP}px`, left: `${left}px`, width: `${width}px` };
});
const spotStyle = computed(() => ({
  top: `${rect.top.value - 6}px`,
  left: `${rect.left.value - 6}px`,
  width: `${rect.width.value + 12}px`,
  height: `${rect.height.value + 12}px`,
}));

onKeyStroke('Escape', () => tours.active.value && tours.close());
</script>

<template>
  <Teleport to="body">
    <template v-if="step">
      <!-- The dimming is the spotlight's huge shadow, so the lit element stays clickable. -->
      <div
        v-if="target"
        class="pointer-events-none fixed z-40 rounded-box ring-4 ring-primary shadow-[0_0_0_9999px_color-mix(in_oklab,var(--color-base-100)_65%,transparent)] transition-all duration-200"
        :style="spotStyle"
        aria-hidden="true"
      />
      <div v-else class="pointer-events-none fixed inset-0 z-40 bg-base-100/60" aria-hidden="true" />
      <div
        ref="card"
        class="fixed z-50 outline-none"
        :style="cardStyle"
        role="dialog"
        :aria-labelledby="titleId"
        tabindex="-1"
        data-testid="tour"
      >
        <OvCard class="shadow-xl">
          <p class="text-xs opacity-60">{{ t('tours.step', count) }}</p>
          <h2 :id="titleId" class="font-display text-lg font-semibold">{{ tr(step.title) }}</h2>
          <p class="text-sm">{{ tr(step.text) }}</p>
          <div class="mt-2 flex items-center justify-between gap-2">
            <OvButton size="sm" variant="ghost" @click="tours.close()">{{ t('tours.skip') }}</OvButton>
            <div class="flex gap-2">
              <OvButton v-if="count.n > 1" size="sm" @click="tours.back()">{{ t('tours.back') }}</OvButton>
              <OvButton size="sm" variant="primary" data-testid="tour-next" @click="tours.next()">
                {{ last ? t('tours.done') : t('tours.next') }}
              </OvButton>
            </div>
          </div>
        </OvCard>
      </div>
    </template>
  </Teleport>
</template>
