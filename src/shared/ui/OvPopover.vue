<script setup lang="ts">
import { onClickOutside, onKeyStroke } from '@vueuse/core';
import { computed, nextTick, useTemplateRef, watch } from 'vue';
import { useAnchorRect } from './useAnchorRect';

/**
 * A panel that opens next to its trigger (pickers, menus). The trigger goes into the `trigger` slot and gets
 * `{ open, toggle }`; the panel is placed on `body` (Teleport) so no `overflow: hidden` cuts it off, and stays in
 * the window. Click outside or Escape closes it; focus moves into the panel when it opens.
 */
const open = defineModel<boolean>('open', { default: false });
const { width = 280, align = 'start', label } = defineProps<{ width?: number; align?: 'start' | 'end'; label?: string }>();

const anchor = useTemplateRef<HTMLElement>('anchor');
const panel = useTemplateRef<HTMLElement>('panel');
const { rect, update } = useAnchorRect(anchor, open);
const EDGE = 8;

const style = computed(() => {
  const box = rect.value;
  const left = align === 'end' ? box.right - width : box.left;
  const below = box.bottom + 4;
  const fitsBelow = below + 320 < box.vh || box.top < 320;
  return {
    width: `${width}px`,
    left: `${Math.max(EDGE, Math.min(left, box.vw - width - EDGE))}px`,
    ...(fitsBelow ? { top: `${below}px` } : { bottom: `${box.vh - box.top + 4}px` }),
  };
});

const toggle = () => {
  update();
  open.value = !open.value;
};
onClickOutside(panel, () => (open.value = false), { ignore: [anchor] });
onKeyStroke('Escape', (e) => {
  if (open.value) {
    e.stopPropagation();
    open.value = false;
    anchor.value?.querySelector<HTMLElement>('button, [tabindex]')?.focus();
  }
});
watch(open, async (isOpen) => {
  if (isOpen) {
    await nextTick();
    panel.value?.querySelector<HTMLElement>('input, textarea, [autofocus], button, [tabindex]:not([tabindex="-1"])')?.focus();
  }
});
</script>

<template>
  <span ref="anchor" class="inline-flex max-w-full min-w-0">
    <slot name="trigger" :open="open" :toggle="toggle" />
  </span>
  <Teleport to="body">
    <Transition
      enter-from-class="-translate-y-1 scale-95 opacity-0"
      enter-active-class="transition duration-150 ease-out motion-reduce:transition-none"
      leave-to-class="opacity-0"
      leave-active-class="transition duration-100 motion-reduce:transition-none"
    >
      <div
        v-if="open"
        ref="panel"
        role="dialog"
        :aria-label="label"
        class="fixed z-[60] max-h-[min(70vh,480px)] overflow-y-auto rounded-box border border-base-300 bg-base-100 p-1 text-sm shadow-xl"
        :style="style"
      >
        <slot :close="() => (open = false)" />
      </div>
    </Transition>
  </Teleport>
</template>
