<script setup lang="ts">
import { computed, onMounted, shallowRef, type ShallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { OvButton, OvDialog } from '@/shared/ui';
import type { AiConfig } from '../providers';
import { provideAiSetup } from './useAiSetup';
import WizardConnect from './WizardConnect.vue';
import WizardDone from './WizardDone.vue';
import WizardModel from './WizardModel.vue';
import WizardProvider from './WizardProvider.vue';
import WizardSteps from './WizardSteps.vue';

/**
 * The set-up wizard of the AI assistant: provider, connection, model, done. It edits a draft and saves it to `config`
 * only at the end ("Start") or, once set up before, from any step ("Apply").
 */
const open = defineModel<boolean>('open', { required: true });
const { config } = defineProps<{ config: ShallowRef<AiConfig> }>();
const { t } = useI18n();

const STEP_KEYS = ['stepProvider', 'stepConnect', 'stepModel', 'stepDone'] as const;
const labels = computed(() => STEP_KEYS.map((key) => t(`ai-assistant.wizard.${key}`)));
const LAST = STEP_KEYS.length - 1;
const STEPS = [WizardProvider, WizardConnect, WizardModel, WizardDone];
/** Set up before: every step can be clicked at once, and changes can be applied from any step. */
const wasConfigured = config.value.configured;
const step = shallowRef(0);
/** The furthest step reached – the steps up to it can be clicked. */
const furthest = shallowRef(wasConfigured ? LAST : 0);
const { draft, info, models, error, test, isTesting, pickInstalledModel } = provideAiSetup(config);

const VALID = [
  () => !!draft.provider,
  () => !!draft.baseUrl && (!info.value.needsKey || !!draft.apiKey),
  () => !!draft.model.trim(),
  () => true,
];
const valid = (index: number) => VALID[index]!();
/** A step change waits for the connection test: until then a second "Next" would go to the same step again. */
const moving = shallowRef(false);
const canNext = computed(() => !moving.value && valid(step.value));
const canApply = computed(() => VALID.every((check) => check()));
const done = (index: number) => index !== step.value && index < LAST && index <= furthest.value && valid(index);
/** A step can be clicked once it was reached and every step before it is filled in. */
const reachable = (index: number) => index <= furthest.value && Array.from({ length: index }, (_, before) => before).every(valid);

async function goTo(index: number): Promise<void> {
  if (moving.value) {
    return;
  }
  moving.value = true;
  try {
    if (index >= 2 && step.value < 2) {
      if (isTesting() || (!models.value.length && !error.value)) {
        await test();
      }
      // a model that is not listed stays while the server is offline
      pickInstalledModel();
    }
    step.value = index;
    furthest.value = Math.max(furthest.value, index);
  } finally {
    moving.value = false;
  }
}
function finish(): void {
  config.value = { ...draft, model: draft.model.trim(), configured: true };
  open.value = false;
}

// set up before: load the models at once, so a jump to the model step shows what is installed
onMounted(() => {
  if (wasConfigured) {
    void test();
  }
});
</script>

<template>
  <OvDialog v-model:open="open" :label="t('ai-assistant.wizard.title')" :close-label="t('ai-assistant.wizard.close')">
    <div class="flex max-h-[90vh] flex-col" data-testid="ai-wizard">
      <header class="space-y-2 border-b border-base-300 p-4">
        <h2 class="font-display text-xl font-semibold">{{ t('ai-assistant.wizard.title') }}</h2>
        <WizardSteps :labels="labels" :step="step" :done="done" :reachable="reachable" @go="goTo" />
      </header>
      <!-- Fixed height: switching steps does not make the dialog jump. -->
      <div class="h-[60vh] overflow-y-auto p-4">
        <component :is="STEPS[step]" />
      </div>
      <footer class="flex flex-wrap items-center gap-2 border-t border-base-300 p-4">
        <OvButton v-if="step > 0" :disabled="moving" data-testid="ai-back" @click="goTo(step - 1)">{{
          t('ai-assistant.wizard.back')
        }}</OvButton>
        <span class="grow" />
        <OvButton v-if="wasConfigured && step < LAST" :disabled="!canApply" data-testid="ai-apply" @click="finish">
          {{ t('ai-assistant.wizard.apply') }}
        </OvButton>
        <OvButton v-if="step < LAST" variant="primary" :disabled="!canNext" data-testid="ai-next" @click="goTo(step + 1)">
          {{ t('ai-assistant.wizard.next') }}
        </OvButton>
        <OvButton v-else variant="primary" data-testid="ai-start" @click="finish">{{ t('ai-assistant.wizard.start') }}</OvButton>
      </footer>
    </div>
  </OvDialog>
</template>
