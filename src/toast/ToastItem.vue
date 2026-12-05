<script setup lang="ts">
import { useIntervalFn, useNow } from '@vueuse/core';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { tr } from '@/shared/i18n/i18n';
import { runToastExtra, type Toast } from './toasts';
import { OvAlert, OvButton, OvIconButton } from '@/shared/ui';

/** One toast. A toast with an action (e.g. "Restore") stands out in both themes and counts down its seconds. */
const { toast } = defineProps<{ toast: Toast }>();
const emit = defineEmits<{ dismiss: [id: number] }>();
const { t } = useI18n();

const ICONS = { info: '♪', success: '✓', error: '⚠' } as const;
const now = useNow({ scheduler: (cb) => useIntervalFn(cb, 1000) });
const secondsLeft = computed(() => Math.max(0, Math.ceil((toast.endsAt - now.value.getTime()) / 1000)));
</script>

<template>
  <OvAlert :tone="toast.action ? 'inverse' : toast.kind" :icon="ICONS[toast.kind]" class="max-w-lg shadow-lg" data-testid="toast">
    <p>{{ tr(toast.text, toast.params) }}</p>
    <OvButton
      v-if="toast.extra"
      variant="bare"
      class="mt-1 text-sm font-semibold underline underline-offset-2 hover:opacity-80"
      data-testid="toast-extra"
      @click="runToastExtra(toast.id)"
      >{{ tr(toast.extra.label, toast.extra.params) }}</OvButton
    >
    <template #actions>
      <template v-if="toast.action">
        <!-- The countdown is shown, not read out every second. -->
        <span class="text-sm tabular-nums opacity-70" aria-hidden="true" data-testid="toast-seconds">{{
          t('toast.secondsLeft', { n: secondsLeft })
        }}</span>
        <OvButton
          variant="bare"
          class="rounded-field border border-current px-2.5 py-0.5 text-sm font-semibold hover:bg-base-100/15"
          data-testid="toast-action"
          @click="(toast.action.run(), emit('dismiss', toast.id))"
          >{{ tr(toast.action.label) }}</OvButton
        >
      </template>
      <OvIconButton size="xs" :label="t('toast.close')" @click="emit('dismiss', toast.id)">✕</OvIconButton>
    </template>
  </OvAlert>
</template>
