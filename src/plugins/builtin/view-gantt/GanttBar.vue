<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { OvButton } from '@/shared/ui';
import type { DragMode } from './gantt';

/**
 * One task on the Gantt chart: a bar (or a diamond for a milestone). Drag it to move, drag its edges to resize, drag
 * from the dot at its end onto another bar to make that task wait for this one. Alt + arrow keys move it,
 * Alt + Shift + arrow keys change its length. Changes go out in whole days.
 */
const {
  id,
  label,
  x,
  width,
  pxPerDay,
  milestone = false,
  colorClass,
  completed = false,
  critical = false,
} = defineProps<{
  id: string;
  label: string;
  x: number;
  width: number;
  pxPerDay: number;
  milestone?: boolean;
  colorClass: string;
  completed?: boolean;
  /** On the critical path: outlined. */
  critical?: boolean;
}>();
const emit = defineEmits<{
  open: [];
  change: [mode: DragMode, days: number];
  link: [targetId: string];
  linking: [delta: { dx: number; dy: number } | undefined];
}>();
const { t } = useI18n();

const drag = shallowRef<{ mode: DragMode | 'link'; x0: number; y0: number; dx: number }>();
// A drag ends in a click on the button; that click must not open the task.
let dragged = false;
const snap = computed(() => (drag.value && drag.value.mode !== 'link' ? Math.round(drag.value.dx / pxPerDay) * pxPerDay : 0));
const left = computed(() => x + (drag.value?.mode === 'end' ? 0 : snap.value));
const size = computed(() => {
  const mode = drag.value?.mode;
  return Math.max(pxPerDay, width + (mode === 'end' ? snap.value : mode === 'start' ? -snap.value : 0));
});

function down(e: PointerEvent, mode: DragMode | 'link') {
  if (e.button !== 0 || (milestone && mode !== 'move' && mode !== 'link')) {
    return;
  }
  (e.target as Element).setPointerCapture(e.pointerId);
  drag.value = { mode, x0: e.clientX, y0: e.clientY, dx: 0 };
}
function move(e: PointerEvent) {
  const d = drag.value;
  if (!d) {
    return;
  }
  drag.value = { ...d, dx: e.clientX - d.x0 };
  if (d.mode === 'link') {
    emit('linking', { dx: e.clientX - d.x0, dy: e.clientY - d.y0 });
  }
}
function up(e: PointerEvent) {
  const d = drag.value;
  drag.value = undefined;
  if (!d) {
    return;
  }
  dragged = d.mode === 'link' || Math.abs(d.dx) > 3;
  if (d.mode === 'link') {
    emit('linking', undefined);
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-bar]')?.dataset.bar;
    if (target && target !== id) {
      emit('link', target);
    }
    return;
  }
  const days = Math.round(d.dx / pxPerDay);
  if (days) {
    emit('change', d.mode, days);
  }
}
function click() {
  if (!dragged) {
    emit('open');
  }
  dragged = false;
}
</script>

<template>
  <OvButton
    variant="bare"
    class="group/bar absolute top-1.5 flex h-6 touch-none items-center text-xs"
    :class="[
      milestone ? 'justify-center' : `rounded-md px-2 text-white ${colorClass}`,
      { 'opacity-60': completed, 'cursor-grabbing': drag, 'ring-2 ring-error ring-offset-1': critical },
    ]"
    :style="{ left: `${milestone ? left - 12 + pxPerDay / 2 : left}px`, width: `${milestone ? 24 : size}px`, userSelect: 'none' }"
    :aria-label="t('view-gantt.barLabel', { name: label })"
    :data-bar="id"
    data-testid="gantt-bar"
    @pointerdown="down($event, 'move')"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="drag = undefined"
    @click="click"
    @keydown.alt.left.exact.prevent="emit('change', 'move', -1)"
    @keydown.alt.right.exact.prevent="emit('change', 'move', 1)"
    @keydown.alt.shift.left.prevent="emit('change', 'end', -1)"
    @keydown.alt.shift.right.prevent="emit('change', 'end', 1)"
  >
    <template v-if="milestone">
      <span class="size-4 rotate-45 rounded-xs" :class="colorClass" aria-hidden="true" />
      <span class="pointer-events-none absolute left-full truncate pl-5 leading-6">{{ label }}</span>
    </template>
    <template v-else>
      <span class="absolute inset-y-0 left-0 w-2 cursor-ew-resize" aria-hidden="true" @pointerdown.stop="down($event, 'start')" />
      <span class="truncate">{{ label }}</span>
      <span class="absolute inset-y-0 right-0 w-2 cursor-ew-resize" aria-hidden="true" @pointerdown.stop="down($event, 'end')" />
    </template>
    <span
      class="absolute top-1/2 -right-4 size-3 -translate-y-1/2 cursor-crosshair rounded-full border-2 border-base-content/50 bg-base-100 opacity-0 group-hover/bar:opacity-100"
      :title="t('view-gantt.linkHint')"
      aria-hidden="true"
      @pointerdown.stop="down($event, 'link')"
    />
  </OvButton>
</template>
