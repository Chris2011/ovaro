<script setup lang="ts">
/**
 * Ovi, drawn in SVG from the Ovaro mark: a round blue-to-violet body whose white check is his smile, two eyes that
 * blink and follow his mood, little arms. Moods: idle (breathes, blinks), happy (hops, arms up), cheering (a completed
 * task: jumps three times, waves both arms), thinking (looks up, a
 * question mark), talking (mouth moves), sleepy (eyes half closed, "z"), waving. Reduced motion: no movement.
 */
import type { Mood } from './mood';
const { mood = 'idle', size = 72 } = defineProps<{ mood?: Mood; size?: number }>();
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 120 120" class="ovi" :class="`ovi--${mood}`" aria-hidden="true">
    <defs>
      <linearGradient id="ovi-body" x1="20" y1="10" x2="100" y2="110" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="var(--color-brand-from)" />
        <stop offset="0.5" stop-color="var(--color-brand-via)" />
        <stop offset="1" stop-color="var(--color-brand-to)" />
      </linearGradient>
    </defs>
    <ellipse class="ovi__shadow" cx="60" cy="112" rx="28" ry="5" fill="currentColor" opacity="0.15" />
    <g class="ovi__body">
      <!-- arms -->
      <path
        class="ovi__arm ovi__arm--left"
        d="M24 70 q-14 4 -16 -8"
        stroke="var(--color-brand-via)"
        stroke-width="7"
        stroke-linecap="round"
        fill="none"
      />
      <path
        class="ovi__arm ovi__arm--right"
        d="M96 70 q14 4 16 -8"
        stroke="var(--color-brand-to)"
        stroke-width="7"
        stroke-linecap="round"
        fill="none"
      />
      <circle cx="60" cy="62" r="40" fill="url(#ovi-body)" />
      <ellipse cx="46" cy="40" rx="14" ry="8" fill="white" opacity="0.18" transform="rotate(-25 46 40)" />
      <!-- eyes -->
      <g class="ovi__eyes">
        <ellipse cx="45" cy="54" rx="7" ry="8.5" fill="white" />
        <ellipse cx="75" cy="54" rx="7" ry="8.5" fill="white" />
        <circle class="ovi__pupil" cx="46" cy="55" r="3.6" fill="var(--color-rail)" />
        <circle class="ovi__pupil" cx="76" cy="55" r="3.6" fill="var(--color-rail)" />
        <rect class="ovi__lid" x="36" y="44" width="48" height="0" fill="var(--color-brand-via)" />
      </g>
      <!-- the check of the logo is his smile -->
      <path
        class="ovi__smile"
        d="M44 74 l10 9 l22 -18"
        stroke="white"
        stroke-width="6"
        stroke-linecap="round"
        stroke-linejoin="round"
        fill="none"
      />
      <ellipse class="ovi__mouth" cx="60" cy="78" rx="6" ry="0" fill="white" />
    </g>
    <text class="ovi__mark" x="94" y="22" font-size="22" font-weight="700" fill="var(--color-brand-to)">?</text>
    <text class="ovi__zzz" x="92" y="24" font-size="16" font-weight="700" fill="var(--color-brand-via)">z</text>
  </svg>
</template>

<style scoped>
.ovi__body {
  transform-origin: 60px 100px;
  animation: ovi-breathe 3.6s ease-in-out infinite;
}
.ovi__lid {
  animation: ovi-blink 5s infinite;
}
.ovi__mark,
.ovi__zzz,
.ovi__mouth {
  opacity: 0;
}
.ovi--happy .ovi__body {
  animation: ovi-hop 0.6s ease-out 2;
}
.ovi--happy .ovi__arm--left {
  transform: rotate(40deg);
  transform-origin: 24px 70px;
}
.ovi--happy .ovi__arm--right {
  transform: rotate(-40deg);
  transform-origin: 96px 70px;
}
.ovi--cheering .ovi__body {
  animation: ovi-hop 0.5s ease-out 3;
}
.ovi--cheering .ovi__arm--left {
  transform-origin: 24px 70px;
  animation: ovi-cheer-left 0.25s ease-in-out 8 alternate;
}
.ovi--cheering .ovi__arm--right {
  transform-origin: 96px 70px;
  animation: ovi-cheer-right 0.25s ease-in-out 8 alternate;
}
.ovi--cheering .ovi__smile {
  transform: scale(1.15) translate(-8px, -6px);
}
.ovi--thinking .ovi__pupil {
  transform: translate(2px, -3px);
}
.ovi--thinking .ovi__mark {
  opacity: 1;
  animation: ovi-float 1.6s ease-in-out infinite;
}
.ovi--thinking .ovi__smile {
  transform: scale(0.8) translate(15px, 18px);
}
.ovi--talking .ovi__smile {
  opacity: 0;
}
.ovi--talking .ovi__mouth {
  opacity: 1;
  animation: ovi-talk 0.28s ease-in-out infinite alternate;
}
.ovi--sleepy .ovi__lid {
  animation: none;
  height: 9px;
}
.ovi--sleepy .ovi__zzz {
  opacity: 1;
  animation: ovi-float 2.4s ease-in-out infinite;
}
.ovi--waving .ovi__arm--right {
  transform-origin: 96px 70px;
  animation: ovi-wave 0.5s ease-in-out 3 alternate;
}
.ovi__arm,
.ovi__pupil,
.ovi__smile {
  transition: transform 0.25s ease;
}
@keyframes ovi-breathe {
  50% {
    transform: scale(1.025, 0.975);
  }
}
@keyframes ovi-blink {
  0%,
  94%,
  100% {
    height: 0;
  }
  97% {
    height: 18px;
  }
}
@keyframes ovi-hop {
  40% {
    transform: translateY(-14px) scale(0.97, 1.04);
  }
  80% {
    transform: translateY(0) scale(1.04, 0.96);
  }
}
@keyframes ovi-cheer-left {
  from {
    transform: rotate(30deg);
  }
  to {
    transform: rotate(70deg);
  }
}
@keyframes ovi-cheer-right {
  from {
    transform: rotate(-30deg);
  }
  to {
    transform: rotate(-70deg);
  }
}
@keyframes ovi-float {
  50% {
    transform: translateY(-4px);
  }
}
@keyframes ovi-talk {
  to {
    ry: 5px;
  }
}
@keyframes ovi-wave {
  to {
    transform: rotate(-60deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .ovi * {
    animation: none !important;
  }
}
</style>
