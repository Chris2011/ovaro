<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { OvButton, OvEmpty } from '@/shared/ui';

const { t } = useI18n();
</script>

<template>
  <OvEmpty icon="search" :title="t('notFound.title')">
    <OvButton to="/home" variant="primary" class="mt-4">{{ t('notFound.back') }}</OvButton>
  </OvEmpty>
</template>
