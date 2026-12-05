<script setup lang="ts">
import { shallowRef } from 'vue';
import OvButton from './OvButton.vue';
import OvIcon from './OvIcon.vue';

/**
 * The "mark complete" control of a task: a round check (a diamond for milestones, a thumb for approvals).
 * `label` is the accessible name ("Mark complete"); the state goes out as `aria-pressed`. Checking it pops.
 */
const checked = defineModel<boolean>({ required: true });
const {
  label,
  shape = 'task',
  size = 'md',
} = defineProps<{ label: string; shape?: 'task' | 'milestone' | 'approval'; size?: 'sm' | 'md' | 'lg' }>();

const SIZES = { sm: 'size-4', md: 'size-[18px]', lg: 'size-6' } as const;
const ICON = { sm: 10, md: 12, lg: 16 } as const;

/** Pops only after a click, not when a completed task is shown. */
const pop = shallowRef(false);
const toggle = () => {
  const next = !checked.value;
  pop.value = next;
  checked.value = next;
};
</script>

<template>
  <OvButton
    variant="bare"
    :aria-pressed="checked"
    :aria-label="label"
    :title="label"
    data-testid="task-check"
    class="inline-flex shrink-0 items-center justify-center border transition-[color,background-color,border-color,scale] active:scale-90"
    :class="[
      SIZES[size],
      pop && 'ov-check-pop',
      shape === 'milestone' ? 'rotate-45 rounded-[3px]' : 'rounded-full',
      checked
        ? 'border-success bg-success text-success-content'
        : 'border-base-content/40 text-base-content/40 hover:border-success hover:text-success',
    ]"
    @click.stop="toggle"
    @animationend="pop = false"
  >
    <OvIcon :name="shape === 'approval' ? 'like' : 'check'" :size="ICON[size]" :class="shape === 'milestone' ? '-rotate-45' : ''" />
  </OvButton>
</template>

<style scoped>
.ov-check-pop {
  animation: ov-check-pop 0.4s cubic-bezier(0.3, 1.6, 0.5, 1);
}
@keyframes ov-check-pop {
  0% {
    scale: 0.7;
  }
  60% {
    scale: 1.25;
  }
  100% {
    scale: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  .ov-check-pop {
    animation: none;
  }
}
</style>
