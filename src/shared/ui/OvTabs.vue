<script setup lang="ts" generic="T extends string">
import OvButton from './OvButton.vue';
import OvIcon from './OvIcon.vue';

/** A row of tabs (underlined). With `to` per item they are router links, otherwise `v-model` picks one. */
export interface TabItem<V extends string> {
  value: V;
  label: string;
  icon?: string;
  to?: string;
  count?: number;
}

const model = defineModel<T>();
const { items, label } = defineProps<{ items: TabItem<T>[]; label: string }>();
</script>

<template>
  <div role="tablist" :aria-label="label" class="flex min-w-0 items-end gap-1 overflow-x-auto overflow-y-hidden border-b border-base-300">
    <OvButton
      v-for="item in items"
      :key="item.value"
      variant="bare"
      role="tab"
      :to="item.to"
      :aria-selected="model === item.value"
      :data-testid="`tab-${item.value}`"
      class="-mb-px flex items-center gap-1.5 border-b-2 px-2.5 pt-1.5 pb-2 text-sm whitespace-nowrap transition-colors"
      :class="
        model === item.value
          ? 'border-primary font-medium text-base-content'
          : 'border-transparent text-base-content/60 hover:text-base-content'
      "
      @click="model = item.value"
    >
      <OvIcon v-if="item.icon" :name="item.icon" :size="15" />
      {{ item.label }}
      <span v-if="item.count" class="rounded-full bg-base-300 px-1.5 text-xs">{{ item.count }}</span>
    </OvButton>
    <slot />
  </div>
</template>
