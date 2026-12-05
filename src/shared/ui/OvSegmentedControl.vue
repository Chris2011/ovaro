<script setup lang="ts" generic="T extends string">
import OvButton from './OvButton.vue';

/** One choice out of a few options, shown side by side (radio group semantics). */
export interface SegmentOption<V extends string> {
  value: V;
  label: string;
  title?: string;
}

const model = defineModel<T>({ required: true });
const { options, label, testIdPrefix } = defineProps<{ options: SegmentOption<T>[]; label: string; testIdPrefix?: string }>();
</script>

<template>
  <div class="join rounded-field border border-base-300 bg-base-100 p-1" role="radiogroup" :aria-label="label">
    <OvButton
      v-for="option in options"
      :key="option.value"
      size="sm"
      :variant="model === option.value ? 'primary' : 'ghost'"
      role="radio"
      :aria-checked="model === option.value"
      :title="option.title"
      :data-testid="testIdPrefix ? `${testIdPrefix}-${option.value}` : undefined"
      class="join-item border-0"
      @click="model = option.value"
    >
      {{ option.label }}
    </OvButton>
  </div>
</template>
