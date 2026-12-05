<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { dates, type Task } from '@/plugin-api';
import { OvButton, OvIcon, OvIconButton, OvInput } from '@/shared/ui';
import { layoutWeek, type Span } from './calendar';

/**
 * One week row of the calendar: day cells (drop targets, "add task" on click) and the task bars across them.
 * In the week view the row is tall; in the month view days outside `month` are dimmed.
 */
const {
  days,
  spans,
  today,
  month,
  tall = false,
  chipClass,
} = defineProps<{
  days: string[];
  spans: Span<Task>[];
  today: string;
  /** `YYYY-MM` of the shown month; unset in the week view. */
  month?: string;
  tall?: boolean;
  chipClass: (task: Task) => string;
}>();
const emit = defineEmits<{
  add: [day: string, name: string];
  drop: [day: string];
  drag: [id: string];
  open: [id: string];
  shift: [id: string, days: number];
}>();
const { t, locale } = useI18n();

const bars = computed(() => layoutWeek(days, spans));
const lanes = computed(() => Math.max(0, ...bars.value.map((b) => b.lane + 1)));
const columns = computed(() => ({ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }));
const label = (day: string) => dates.fromIsoDate(day).toLocaleDateString(locale.value, { weekday: 'long', day: 'numeric', month: 'long' });

const adding = shallowRef<string>();
const draft = shallowRef('');
const draftInput = useTemplateRef<{ $el: HTMLInputElement }>('draftInput');
async function startAdding(day: string) {
  adding.value = day;
  draft.value = '';
  await nextTick();
  draftInput.value?.$el.focus();
}
function commit() {
  const name = draft.value.trim();
  if (adding.value && name) {
    emit('add', adding.value, name);
  }
  adding.value = undefined;
}
</script>

<template>
  <div class="relative border-b border-base-300" :class="tall ? 'min-h-[60vh]' : 'min-h-28'">
    <div class="absolute inset-0 grid" :style="columns">
      <div
        v-for="day in days"
        :key="day"
        class="group/day border-r border-base-300 p-1 last:border-r-0"
        :class="[
          month && day.slice(0, 7) !== month ? 'bg-base-200/60 text-base-content/50' : '',
          dates.isWeekend(day) ? 'bg-base-200/30' : '',
        ]"
        :data-day="day"
        @click="startAdding(day)"
        @dragover.prevent
        @drop.prevent="emit('drop', day)"
      >
        <div class="flex items-center">
          <span
            class="inline-flex size-6 items-center justify-center rounded-full text-xs"
            :class="day === today ? 'bg-primary font-semibold text-primary-content' : ''"
            :aria-current="day === today ? 'date' : undefined"
          >
            {{ dates.fromIsoDate(day).getDate() }}
          </span>
          <OvIconButton
            size="xs"
            class="ml-auto opacity-0 group-hover/day:opacity-100 focus:opacity-100"
            :label="t('view-calendar.addOn', { date: label(day) })"
            @click.stop="startAdding(day)"
          >
            <OvIcon name="add" />
          </OvIconButton>
        </div>
      </div>
    </div>
    <div class="pointer-events-none relative grid gap-y-0.5 pt-8 pb-1" :style="{ ...columns, gridAutoRows: '22px' }">
      <OvButton
        v-for="bar in bars"
        :key="bar.item.id"
        variant="bare"
        class="pointer-events-auto mx-0.5 truncate rounded-md px-1.5 text-left text-xs leading-[22px]"
        :class="[
          chipClass(bar.item),
          { 'rounded-l-none': bar.cutStart, 'rounded-r-none': bar.cutEnd, 'line-through opacity-60': bar.item.completed },
        ]"
        :style="{ gridColumn: `${bar.from + 1} / ${bar.to + 2}`, gridRow: bar.lane + 1 }"
        :title="t('view-calendar.chipHint', { name: bar.item.name })"
        draggable="true"
        data-testid="calendar-chip"
        @click.stop="emit('open', bar.item.id)"
        @dragstart="emit('drag', bar.item.id)"
        @keydown.alt.left.prevent="emit('shift', bar.item.id, -1)"
        @keydown.alt.right.prevent="emit('shift', bar.item.id, 1)"
        @keydown.alt.up.prevent="emit('shift', bar.item.id, -7)"
        @keydown.alt.down.prevent="emit('shift', bar.item.id, 7)"
      >
        <OvIcon v-if="bar.item.type === 'milestone'" name="milestone" :size="11" class="mr-0.5 inline" />{{
          bar.item.name || t('view-calendar.untitled')
        }}
      </OvButton>
      <div
        v-if="adding"
        class="pointer-events-auto mx-0.5"
        :style="{ gridColumn: days.indexOf(adding) + 1, gridRow: lanes + 1 }"
        @click.stop
      >
        <OvInput
          ref="draftInput"
          v-model="draft"
          size="sm"
          class="h-[22px]! text-xs"
          :aria-label="t('view-calendar.newTaskName')"
          :placeholder="t('view-calendar.newTaskName')"
          @keydown.enter="commit"
          @keydown.esc="adding = undefined"
          @blur="commit"
        />
      </div>
    </div>
  </div>
</template>
