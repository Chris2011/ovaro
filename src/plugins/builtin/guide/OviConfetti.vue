<script setup lang="ts">
/**
 * A burst of confetti from Ovi when a task is completed: small pieces in the theme colours fly up and out, then fall
 * and fade. Pure CSS, gone after 1.6 s; nothing at all with reduced motion.
 */
const COLORS = ['bg-primary', 'bg-secondary', 'bg-accent', 'bg-success', 'bg-warning', 'bg-info'];
const pieces = Array.from({ length: 28 }, (_, i) => {
  const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.3;
  const distance = 60 + Math.random() * 90;
  return {
    color: COLORS[i % COLORS.length],
    round: i % 3 === 0,
    style: {
      '--x': `${Math.cos(angle) * distance}px`,
      '--y': `${Math.sin(angle) * distance}px`,
      '--r': `${Math.round(Math.random() * 720 - 360)}deg`,
      animationDelay: `${Math.random() * 120}ms`,
    },
  };
});
</script>

<template>
  <span class="pointer-events-none absolute top-1/3 left-1/2 motion-reduce:hidden" aria-hidden="true" data-testid="ovi-confetti">
    <span
      v-for="(p, i) in pieces"
      :key="i"
      class="confetti absolute size-2"
      :class="[p.color, p.round ? 'rounded-full' : 'h-1 rounded-[1px]']"
      :style="p.style"
    />
  </span>
</template>

<style scoped>
.confetti {
  opacity: 0;
  animation: confetti-burst 1.5s cubic-bezier(0.2, 0.7, 0.4, 1) forwards;
}
@keyframes confetti-burst {
  0% {
    opacity: 1;
    transform: translate(0, 0) rotate(0) scale(0.6);
  }
  45% {
    opacity: 1;
    transform: translate(var(--x), var(--y)) rotate(calc(var(--r) / 2)) scale(1);
  }
  100% {
    opacity: 0;
    transform: translate(calc(var(--x) * 1.15), calc(var(--y) + 120px)) rotate(var(--r)) scale(0.9);
  }
}
</style>
