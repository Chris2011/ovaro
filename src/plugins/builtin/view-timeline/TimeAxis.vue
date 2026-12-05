<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { dates } from '@/plugin-api';
import { ticks, UNITS, type Unit, type Zoom } from './timeline';

/** The two header rows of the time axis (e.g. months above days) for the shown range. */
const { from, to, zoom, pxPerDay } = defineProps<{ from: string; to: string; zoom: Zoom; pxPerDay: number }>();
const { locale } = useI18n();

const FORMATS: Partial<Record<Unit, Intl.DateTimeFormatOptions>> = {
  week: { day: 'numeric', month: 'short' },
  month: { month: 'short' },
};
function label(iso: string, unit: Unit, top: boolean): string {
  const d = dates.fromIsoDate(iso);
  if (unit === 'day') {
    return String(d.getDate());
  }
  if (unit === 'year') {
    return String(d.getFullYear());
  }
  if (unit === 'quarter') {
    return `Q${Math.floor(d.getMonth() / 3) + 1}`;
  }
  return d.toLocaleDateString(locale.value, top ? { month: 'long', year: 'numeric' } : FORMATS[unit]);
}
const rows = computed(() =>
  UNITS[zoom].map((unit, i) => ticks(from, to, unit).map((tick) => ({ ...tick, label: label(tick.date, unit, i === 0) }))),
);
</script>

<template>
  <div class="text-xs text-base-content/70" aria-hidden="true">
    <div v-for="(row, i) in rows" :key="i" class="flex h-6" :class="i === 0 ? 'font-medium' : 'border-t border-base-200'">
      <div
        v-for="tick in row"
        :key="tick.date"
        class="shrink-0 truncate border-l border-base-200 px-1 leading-6"
        :style="{ width: `${tick.days * pxPerDay}px` }"
      >
        {{ tick.label }}
      </div>
    </div>
  </div>
</template>
