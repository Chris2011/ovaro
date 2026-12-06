<script setup lang="ts">
import { shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginContext, User } from '@/plugin-api';
import { OvButton, OvIcon, OvIconButton, OvInput, OvPopover } from '@/shared/ui';

/** Capacity (hours per week) and vacation of one person, changed with `user.update`. */
const { ctx, user } = defineProps<{ ctx: PluginContext; user: User }>();
const { t } = useI18n();
const open = shallowRef(false);
const from = shallowRef('');
const to = shallowRef('');
const update = (changes: Record<string, unknown>) => ctx.commands.execute('user.update', { id: user.id, ...changes });

function start(toggle: () => void) {
  from.value = user.vacation?.from ?? '';
  to.value = user.vacation?.to ?? '';
  toggle();
}
function saveVacation() {
  if (from.value && to.value) {
    void update({ vacation: from.value <= to.value ? { from: from.value, to: to.value } : { from: to.value, to: from.value } });
  }
}
</script>

<template>
  <OvPopover v-model:open="open" :width="260" :label="t('workload.settingsOf', { name: user.name })">
    <template #trigger="{ toggle }">
      <OvIconButton size="xs" :label="t('workload.settingsOf', { name: user.name })" @click="start(toggle)"
        ><OvIcon name="settings"
      /></OvIconButton>
    </template>
    <form class="flex flex-col gap-2 p-3" @submit.prevent="open = false">
      <label class="flex flex-col gap-1 text-xs">
        {{ t('workload.capacity') }}
        <OvInput
          type="number"
          size="sm"
          min="0"
          :model-value="user.capacity"
          @change="(e: Event) => update({ capacity: Math.max(0, Number((e.target as HTMLInputElement).value) || 0) })"
        />
      </label>
      <fieldset class="flex flex-col gap-1 text-xs">
        <legend class="mb-1">{{ t('workload.vacation') }}</legend>
        <OvInput v-model="from" type="date" size="sm" :aria-label="t('workload.vacationFrom')" @change="saveVacation" />
        <OvInput v-model="to" type="date" size="sm" :aria-label="t('workload.vacationTo')" @change="saveVacation" />
        <OvButton v-if="user.vacation" size="xs" variant="ghost" @click="update({ vacation: null })">{{
          t('workload.clearVacation')
        }}</OvButton>
      </fieldset>
    </form>
  </OvPopover>
</template>
