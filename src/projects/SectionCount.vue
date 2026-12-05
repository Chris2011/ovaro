<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { OvBadge, OvButton, OvIcon } from '@/shared/ui';

/**
 * The task count in front of a section's name. Completed tasks the filter hides show as "✓ 3" next to it (a click
 * shows them), so a section reads "0" only when it is really empty. A board column adds its WIP `limit`; `over` marks it.
 */
const {
  count,
  hiddenDone = 0,
  limit,
  over = false,
} = defineProps<{ count: number; hiddenDone?: number; limit?: number; over?: boolean }>();
const emit = defineEmits<{ showDone: [] }>();
const { t } = useI18n();
</script>

<template>
  <span class="flex shrink-0 items-center gap-1">
    <OvBadge
      v-if="count || limit || !hiddenDone"
      :tone="over ? 'error' : 'primary'"
      :title="t('sections.taskCount', count)"
      data-testid="section-count"
      >{{ count }}<template v-if="limit">/{{ limit }}</template></OvBadge
    >
    <OvButton
      v-if="hiddenDone"
      variant="bare"
      class="flex items-center gap-0.5 rounded-full px-1.5 text-xs opacity-60 hover:bg-base-200 hover:opacity-100"
      :data-tip="t('sections.hiddenDone', { n: hiddenDone })"
      :aria-label="t('sections.hiddenDone', { n: hiddenDone })"
      data-testid="section-hidden-done"
      @click="emit('showDone')"
    >
      <OvIcon name="check" :size="12" />{{ hiddenDone }}
    </OvButton>
  </span>
</template>
