<script setup lang="ts">
import { computed } from 'vue';
import { tr } from '@/shared/i18n/i18n';
import { glossary } from './glossary';
import { OvInfoTip } from '@/shared/ui';

/** Wraps a technical word; tap or hover shows the plain-language explanation from the glossary. */
const { id } = defineProps<{ id: string }>();
const entry = computed(() => glossary.get(id));
</script>

<template>
  <OvInfoTip :title="entry ? tr(entry.title) : id" :text="entry ? tr(entry.text) : undefined">
    <slot />
  </OvInfoTip>
</template>
