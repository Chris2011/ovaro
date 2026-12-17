<script setup lang="ts">
import { shallowRef } from 'vue';

/**
 * A grip on the right edge of a column that makes it wider or narrower: drag it, or focus it and use the arrow keys
 * (Home/End for the limits); a double click goes back to `initial`. `v-model` follows the drag, `commit` fires once
 * with the final width – store that one. The parent is `relative`.
 */
const width = defineModel<number>({ required: true });
const { min, max, initial, label } = defineProps<{ min: number; max: number; initial: number; label: string }>();
const emit = defineEmits<{ commit: [width: number] }>();

const STEP = 16;
const clamp = (w: number) => Math.round(Math.min(max, Math.max(min, w)));
// the model shows a new value only once the parent has taken it, so the value to store is kept here
const set = (w: number) => {
  const next = clamp(w);
  width.value = next;
  emit('commit', next);
};

const start = shallowRef<{ x: number; width: number; now: number } | null>(null);
function down(e: PointerEvent) {
  e.preventDefault();
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  start.value = { x: e.clientX, width: width.value, now: width.value };
}
function move(e: PointerEvent) {
  if (start.value) {
    start.value.now = clamp(start.value.width + e.clientX - start.value.x);
    width.value = start.value.now;
  }
}
function up() {
  if (start.value) {
    const { now } = start.value;
    start.value = null;
    emit('commit', now);
  }
}
const KEYS: Record<string, (w: number) => number> = {
  ArrowLeft: (w) => w - STEP,
  ArrowRight: (w) => w + STEP,
  Home: () => min,
  End: () => max,
};
function key(e: KeyboardEvent) {
  const next = KEYS[e.key];
  if (next) {
    e.preventDefault();
    set(next(width.value));
  }
}
</script>

<template>
  <div
    role="separator"
    tabindex="0"
    aria-orientation="vertical"
    :aria-label="label"
    :aria-valuenow="width"
    :aria-valuemin="min"
    :aria-valuemax="max"
    :title="label"
    class="group absolute inset-y-0 -right-1 z-10 w-2 cursor-col-resize touch-none outline-none"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="up"
    @dblclick="set(initial)"
    @keydown="key"
  >
    <span
      class="mx-auto block h-full w-0.5 transition-colors group-hover:bg-primary/60 group-focus-visible:bg-primary"
      :class="{ 'bg-primary': start }"
    />
  </div>
</template>
