<script setup lang="ts">
import { useIntervalFn } from '@vueuse/core';
import { computed, shallowRef } from 'vue';
import type { PluginContext } from '@/plugin-api';
import { OvButton, OvIcon } from '@/shared/ui';

/** The timer in the corner: 25 minutes of focus, 5 of break, a toast at each change. A click starts or pauses it. */
const { ctx } = defineProps<{ ctx: PluginContext }>();
const WORK = 25 * 60;
const BREAK = 5 * 60;
const left = shallowRef(WORK);
const onBreak = shallowRef(false);
const timer = useIntervalFn(
  () => {
    left.value -= 1;
    if (left.value <= 0) {
      onBreak.value = !onBreak.value;
      left.value = onBreak.value ? BREAK : WORK;
      ctx.ui.toast({ kind: 'info', text: onBreak.value ? 'pomodoro.break' : 'pomodoro.work' });
    }
  },
  1000,
  { immediate: false },
);
const text = computed(() => `${String(Math.floor(left.value / 60)).padStart(2, '0')}:${String(left.value % 60).padStart(2, '0')}`);
const toggle = () => (timer.isActive.value ? timer.pause() : timer.resume());
</script>

<template>
  <OvButton
    size="sm"
    :variant="timer.isActive.value ? 'primary' : 'default'"
    class="rounded-full shadow"
    :aria-label="ctx.i18n.t('pomodoro.name')"
    @click="toggle"
  >
    <OvIcon :name="onBreak ? 'sun' : 'timer'" />{{ text }}
  </OvButton>
</template>
