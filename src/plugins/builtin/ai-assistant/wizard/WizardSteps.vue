<script setup lang="ts">
import { OvButton } from '@/shared/ui';

/** The wizard's steps under its title: done ones ticked, reached ones clickable. */
const { labels, step, done, reachable } = defineProps<{
  labels: readonly string[];
  step: number;
  done: (index: number) => boolean;
  reachable: (index: number) => boolean;
}>();
const emit = defineEmits<{ go: [index: number] }>();

type State = 'current' | 'done' | 'open';
const stateOf = (index: number): State => (index === step ? 'current' : done(index) ? 'done' : 'open');
const TEXTS = { current: 'font-semibold', done: 'text-success', open: 'opacity-70' } as const;
const DOTS = { current: 'border-primary bg-primary text-primary-content', done: 'border-current', open: 'border-current' } as const;
</script>

<template>
  <ol class="flex flex-wrap gap-x-4 gap-y-1 text-sm" data-testid="ai-wizard-steps">
    <li v-for="(label, index) in labels" :key="label">
      <OvButton
        variant="bare"
        class="flex items-center gap-1.5 enabled:hover:underline"
        :class="TEXTS[stateOf(index)]"
        :disabled="index === step || !reachable(index)"
        :aria-current="index === step ? 'step' : undefined"
        @click="emit('go', index)"
      >
        <span class="inline-flex size-5 items-center justify-center rounded-full border text-xs" :class="DOTS[stateOf(index)]">
          {{ stateOf(index) === 'done' ? '✓' : index + 1 }}
        </span>
        {{ label }}
      </OvButton>
    </li>
  </ol>
</template>
