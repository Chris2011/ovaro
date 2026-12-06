<script setup lang="ts">
import { shallowRef, type ShallowRef } from 'vue';
import Approvals from './Approvals.vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext } from '@/plugin-api';
import { OvPageHeader, OvTabs } from '@/shared/ui';
import BudgetList from './BudgetList.vue';
import type { Budgets } from './index';
import Timesheet from './Timesheet.vue';

/** Time tracking page: my weekly timesheet, the timesheets handed in for approval, and budgets and rates per project. */
const { ctx, budgets } = defineProps<{ ctx: PluginContext; budgets: ShallowRef<Budgets> }>();
const { t } = useI18n();
const tab = shallowRef<'timesheet' | 'approvals' | 'budgets'>('timesheet');
</script>

<template>
  <section class="mx-auto max-w-6xl px-6 py-8">
    <OvPageHeader :title="t('time-tracking.name')" :subtitle="t('time-tracking.subtitle')" />
    <OvTabs
      v-model="tab"
      :label="t('time-tracking.name')"
      :items="[
        { value: 'timesheet', label: t('time-tracking.timesheet'), icon: 'calendar-days' },
        { value: 'approvals', label: t('time-tracking.approvals'), icon: 'check-circle' },
        { value: 'budgets', label: t('time-tracking.budgets'), icon: 'gauge' },
      ]"
    />
    <Timesheet v-if="tab === 'timesheet'" :ctx="ctx" />
    <Approvals v-else-if="tab === 'approvals'" :ctx="ctx" />
    <BudgetList v-else :ctx="ctx" :budgets="budgets" />
  </section>
</template>
