<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { StatusColor } from '@/plugin-api';
import { OvChip } from '@/shared/ui';

/** A status (on track, at risk …) as a coloured chip; nothing when there is none. */
const { status } = defineProps<{ status?: StatusColor }>();
const { t } = useI18n();
const COLOR: Record<StatusColor, string> = {
  on_track: 'green',
  at_risk: 'yellow-orange',
  off_track: 'red',
  on_hold: 'blue',
  complete: 'blue-green',
  achieved: 'green',
  partial: 'yellow',
  missed: 'red',
  dropped: 'cool-gray',
};
</script>

<template>
  <OvChip v-if="status" :color="COLOR[status]">{{ t(`status.${status}`) }}</OvChip>
</template>
