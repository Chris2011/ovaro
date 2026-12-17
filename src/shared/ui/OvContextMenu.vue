<script setup lang="ts">
import { onClickOutside, onKeyStroke, useWindowSize } from '@vueuse/core';
import { computed, nextTick, shallowRef, useTemplateRef, watch } from 'vue';

/**
 * A menu at the mouse pointer (right click) – or under the element, when the menu key or Shift+F10 opened it.
 * Give it the `contextmenu` event: `<div @contextmenu="menu.show">`. Click outside or Escape closes it; focus moves
 * into it. The panel goes to `body`, stays in the window and gets the slot's content with `close`.
 */
const { width = 240, label } = defineProps<{ width?: number; label: string }>();
const open = defineModel<boolean>('open', { default: false });

const panel = useTemplateRef<HTMLElement>('panel');
const at = shallowRef({ x: 0, y: 0 });
let back: HTMLElement | null = null;
const { width: vw, height: vh } = useWindowSize();
const EDGE = 8;

/** Opens the menu for a `contextmenu` event. */
function show(e: MouseEvent) {
  e.preventDefault();
  back = e.currentTarget as HTMLElement;
  // a keyboard opens it with no pointer position: then under the element
  const box = back.getBoundingClientRect();
  at.value = e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : { x: box.left + 8, y: box.bottom };
  open.value = true;
}
defineExpose({ show });

const style = computed(() => {
  const fitsBelow = at.value.y + 320 < vh.value;
  return {
    width: `${width}px`,
    left: `${Math.max(EDGE, Math.min(at.value.x, vw.value - width - EDGE))}px`,
    ...(fitsBelow ? { top: `${at.value.y}px` } : { bottom: `${Math.max(EDGE, vh.value - at.value.y)}px` }),
  };
});

onClickOutside(panel, () => (open.value = false));
onKeyStroke('Escape', (e) => {
  if (open.value) {
    e.stopPropagation();
    open.value = false;
    back?.querySelector<HTMLElement>('a, button, [tabindex]')?.focus();
  }
});
watch(open, async (isOpen) => {
  if (isOpen) {
    await nextTick();
    panel.value?.querySelector<HTMLElement>('button, [tabindex]:not([tabindex="-1"])')?.focus();
  }
});
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-from-class="scale-95 opacity-0"
      enter-active-class="transition duration-100 ease-out motion-reduce:transition-none"
      leave-to-class="opacity-0"
      leave-active-class="transition duration-75 motion-reduce:transition-none"
    >
      <div
        v-if="open"
        ref="panel"
        :aria-label="label"
        class="fixed z-[60] max-h-[min(70vh,480px)] overflow-y-auto rounded-box border border-base-300 bg-base-100 p-1 text-sm shadow-xl"
        :style="style"
        @contextmenu.prevent
      >
        <slot :close="() => (open = false)" />
      </div>
    </Transition>
  </Teleport>
</template>
