<script setup lang="ts">
import { useEventListener, useTimeoutFn } from '@vueuse/core';
import { shallowRef } from 'vue';

/**
 * One tooltip for the whole app, mounted once: hovering (or focusing with the keyboard) anything with `data-tip`, a
 * `title`, or an icon-only button, link or icon with an `aria-label` shows that text after a short pause. `title` is
 * moved to `data-tip` so the browser's own tooltip does not show twice. The tooltip is only visual (`aria-hidden`):
 * screen readers already read the label.
 */
const SELECTOR = '[data-tip], [title], button[aria-label], a[aria-label], [role="img"][aria-label]';
const GAP = 6;
const EDGE = 8;

const tip = shallowRef<{ text: string; left: number; top: number; above: boolean }>();
let target: HTMLElement | undefined;

function textOf(el: HTMLElement): string | undefined {
  const title = el.getAttribute('title');
  if (title) {
    el.dataset.tip = title;
    el.removeAttribute('title');
  }
  if (el.dataset.tip) {
    return el.dataset.tip;
  }
  const label = el.getAttribute('aria-label');
  // a control with visible text explains itself
  return label && !(el.textContent ?? '').trim() ? label : undefined;
}

const { start, stop } = useTimeoutFn(
  () => {
    const text = target?.isConnected ? textOf(target) : undefined;
    if (!target || !text) {
      return;
    }
    const r = target.getBoundingClientRect();
    const above = r.top > 40;
    tip.value = {
      text,
      left: Math.max(EDGE, Math.min(r.left + r.width / 2, window.innerWidth - EDGE)),
      top: above ? r.top - GAP : r.bottom + GAP,
      above,
    };
  },
  350,
  { immediate: false },
);

function hide() {
  stop();
  target = undefined;
  tip.value = undefined;
}
function enter(el: EventTarget | null) {
  const found = el instanceof Element ? el.closest<HTMLElement>(SELECTOR) : null;
  if (found === target) {
    return;
  }
  hide();
  if (found && textOf(found)) {
    target = found;
    start();
  }
}

useEventListener(document, 'pointerover', (e: PointerEvent) => (e.pointerType === 'touch' ? hide() : enter(e.target)), { passive: true });
useEventListener(document, 'focusin', (e: FocusEvent) => {
  if (e.target instanceof Element && e.target.matches(':focus-visible')) {
    enter(e.target);
  }
});
useEventListener(document, 'focusout', hide);
useEventListener(document, 'pointerdown', hide, { capture: true, passive: true });
useEventListener(document, 'keydown', (e: KeyboardEvent) => e.key === 'Escape' && hide());
useEventListener(window, 'scroll', hide, { capture: true, passive: true });
</script>

<template>
  <Teleport to="body">
    <span
      v-if="tip"
      aria-hidden="true"
      class="pointer-events-none fixed z-[70] max-w-64 -translate-x-1/2 whitespace-pre-line rounded-md bg-neutral px-2 py-1 text-xs text-neutral-content shadow-lg motion-safe:animate-[ov-tip_120ms_ease-out]"
      :class="tip.above ? '-translate-y-full' : ''"
      :style="{ left: `${tip.left}px`, top: `${tip.top}px` }"
      data-testid="tooltip"
      >{{ tip.text }}</span
    >
  </Teleport>
</template>

<style>
@keyframes ov-tip {
  from {
    opacity: 0;
  }
}
</style>
