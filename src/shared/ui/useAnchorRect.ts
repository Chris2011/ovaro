import { useEventListener } from '@vueuse/core';
import { shallowRef, watch, type MaybeRefOrGetter, type Ref, toValue } from 'vue';

/**
 * Position of an element on screen, measured only while `active` (an open popover or tooltip). Lists render
 * hundreds of closed pickers; measuring all of them on every scroll forces layout and makes scrolling jank.
 */
export function useAnchorRect(target: Ref<HTMLElement | null | undefined>, active: MaybeRefOrGetter<boolean>) {
  const rect = shallowRef({ left: 0, right: 0, top: 0, bottom: 0, vw: 0, vh: 0 });
  const update = () => {
    const r = target.value?.getBoundingClientRect();
    if (r) {
      rect.value = { left: r.left, right: r.right, top: r.top, bottom: r.bottom, vw: window.innerWidth, vh: window.innerHeight };
    }
  };
  watch(
    () => toValue(active),
    (on) => on && update(),
    { immediate: true },
  );
  const win = () => (toValue(active) ? window : undefined);
  useEventListener(win, 'scroll', update, { capture: true, passive: true });
  useEventListener(win, 'resize', update, { passive: true });
  return { rect, update };
}
