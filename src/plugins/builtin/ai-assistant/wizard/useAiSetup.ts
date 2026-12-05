import { computed, inject, provide, reactive, shallowRef, type InjectionKey, type ShallowRef } from 'vue';
import { AppError } from '@/plugin-api';
import { MODEL_PRESETS, RECOMMENDED_QUANT, presetVariants, type ModelPreset, type PresetVariant } from '../presets';
import { downloads, listModels, listQuants, normModel, providerInfo, startDownload, type AiConfig, type ProviderId } from '../providers';
import { toAiError } from '../http';

function createSetup(config: ShallowRef<AiConfig>) {
  /** The settings being edited – written to `config` only on "Apply" or "Start". */
  const draft = reactive<AiConfig>({ ...config.value });
  const info = computed(() => providerInfo(draft.provider));
  const models = shallowRef<string[]>([]);
  /** Quantization of the installed models (Ollama only). */
  const quants = shallowRef<Record<string, string>>({});
  const error = shallowRef<AppError>();
  const testing = shallowRef(false);
  const installed = (name: string) => models.value.some((model) => normModel(model) === normModel(name));

  async function refreshModels(): Promise<void> {
    models.value = await listModels(draft);
    quants.value = await listQuants(draft);
  }
  /** A running connection test – going to the model step waits for it instead of starting a second one. */
  let pending: Promise<void> | undefined;
  async function runTest(): Promise<void> {
    testing.value = true;
    error.value = undefined;
    models.value = [];
    try {
      await refreshModels();
      if (!models.value.length) {
        error.value = new AppError('ai-assistant.noModels');
      }
    } catch (reason) {
      error.value = toAiError(reason);
    } finally {
      testing.value = false;
    }
  }
  const test = () => (pending ??= runTest().finally(() => (pending = undefined)));
  const isTesting = () => !!pending;

  function chooseProvider(id: ProviderId): void {
    if (draft.provider !== id) {
      draft.provider = id;
      draft.baseUrl = providerInfo(id).baseUrl;
      draft.model = '';
      models.value = [];
      quants.value = {};
      error.value = undefined;
    }
  }

  /** The quantization picked per preset (until then: the installed one, else Q4_K_M). */
  const chosenQuants = reactive<Record<string, string>>({});
  const variantInstalled = (variant: PresetVariant) => installed(variant.name);
  function variantOf(preset: ModelPreset): PresetVariant {
    const variants = presetVariants(preset);
    return (
      variants.find((v) => v.quant === chosenQuants[preset.id]) ??
      variants.find((v) => v.name === draft.model && variantInstalled(v)) ??
      variants.find(variantInstalled) ??
      variants.find((v) => v.quant === RECOMMENDED_QUANT) ??
      variants[0]!
    );
  }
  function choosePreset(preset: ModelPreset): void {
    const variant = variantOf(preset);
    if (variantInstalled(variant)) {
      draft.model = variant.name;
    }
  }
  /** When the model step opens without an installed model: the first installed preset, else the first model. */
  function pickInstalledModel(): void {
    if (models.value.length && (!draft.model || !installed(draft.model))) {
      draft.model = MODEL_PRESETS.flatMap(presetVariants).find(variantInstalled)?.name ?? models.value[0]!;
    }
  }
  /** Downloads a preset with Ollama and chooses it. */
  async function install(preset: ModelPreset): Promise<void> {
    const variant = variantOf(preset);
    delete downloads[variant.name];
    if (await startDownload(draft, variant.name)) {
      await refreshModels();
      draft.model = variant.name;
    }
  }

  return {
    draft,
    info,
    models,
    quants,
    error,
    testing,
    test,
    isTesting,
    chooseProvider,
    chosenQuants,
    variantInstalled,
    variantOf,
    choosePreset,
    pickInstalledModel,
    install,
  };
}
export type AiSetup = ReturnType<typeof createSetup>;

const AI_SETUP: InjectionKey<AiSetup> = Symbol('aiSetup');

/** Creates the wizard's state (draft settings, the server's models, presets) for its steps. */
export function provideAiSetup(config: ShallowRef<AiConfig>): AiSetup {
  const setup = createSetup(config);
  provide(AI_SETUP, setup);
  return setup;
}

/** The state of the wizard this step belongs to. */
export function useAiSetup(): AiSetup {
  const setup = inject(AI_SETUP);
  if (!setup) {
    throw new Error('useAiSetup() outside AiWizard');
  }
  return setup;
}
