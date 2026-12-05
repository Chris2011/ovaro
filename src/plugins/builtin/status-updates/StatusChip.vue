<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { StatusColor } from '@/plugin-api';
import { OvChip } from '@/shared/ui';
import { STATUS_COLORS } from './summary';

/** A status ("On track", "At risk" …) as a coloured chip. */
const { status } = defineProps<{ status: StatusColor }>();
const { t } = useI18n();
</script>

<template>
  <OvChip :color="STATUS_COLORS[status]">{{ t(`status.${status}`) }}</OvChip>
</template>
