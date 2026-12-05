/**
 * Free local models that chat well and can call tools (the assistant will run Ovaro's commands with them), as
 * Ollama names. Size in GB of the Q4_K_M download; `note` is an i18n key.
 */
export interface ModelPreset {
  id: string;
  label: string;
  size: number;
  note: string;
  /** The quantizations to choose from and the Ollama tag of each (Q4_K_M is `id` itself). */
  quants: { list: string[]; tag: (quant: string) => string };
}

/** The usual best trade-off between size, speed and accuracy. */
export const RECOMMENDED_QUANT = 'Q4_K_M';
/** Rough bits per weight – estimates the size of a quantization from the Q4_K_M one. */
const QUANT_BITS: Record<string, number> = { Q3_K_M: 3.9, Q4_K_M: 4.85, Q5_K_M: 5.7, Q6_K: 6.6, Q8_0: 8.5, F16: 16 };
const QUANTS = Object.keys(QUANT_BITS);
/** Ollama's tags spell quantizations in lower case: "…-instruct-q5_K_M", "…-fp16". */
const ollamaTag = (prefix: string) => (quant: string) => prefix + (quant === 'F16' ? 'fp16' : `q${quant.slice(1)}`);

const N = 'ai-assistant.presets';
export const MODEL_PRESETS: ModelPreset[] = [
  {
    id: 'qwen2.5:3b',
    label: 'Qwen2.5 3B',
    size: 1.9,
    note: `${N}.qwen3b`,
    quants: { list: QUANTS, tag: ollamaTag('qwen2.5:3b-instruct-') },
  },
  {
    id: 'qwen3:8b',
    label: 'Qwen3 8B',
    size: 5.2,
    note: `${N}.qwen3`,
    quants: { list: ['Q4_K_M', 'Q8_0', 'F16'], tag: ollamaTag('qwen3:8b-') },
  },
  {
    id: 'qwen2.5:7b',
    label: 'Qwen2.5 7B',
    size: 4.7,
    note: `${N}.qwen7b`,
    quants: { list: QUANTS, tag: ollamaTag('qwen2.5:7b-instruct-') },
  },
  {
    id: 'llama3.1:8b',
    label: 'Llama 3.1 8B',
    size: 4.9,
    note: `${N}.llama31`,
    quants: { list: QUANTS, tag: ollamaTag('llama3.1:8b-instruct-') },
  },
  {
    id: 'qwen2.5:14b',
    label: 'Qwen2.5 14B',
    size: 9.0,
    note: `${N}.qwen14b`,
    quants: { list: QUANTS, tag: ollamaTag('qwen2.5:14b-instruct-') },
  },
];

/** One quantization of a preset: the model name to download and use, and its size (estimated except Q4_K_M). */
export interface PresetVariant {
  quant: string;
  name: string;
  size: number;
  estimated: boolean;
}

export const presetVariants = (preset: ModelPreset): PresetVariant[] =>
  preset.quants.list.map((quant) =>
    quant === RECOMMENDED_QUANT
      ? { quant, name: preset.id, size: preset.size, estimated: false }
      : {
          quant,
          name: preset.quants.tag(quant),
          size: Math.round(((preset.size * QUANT_BITS[quant]!) / QUANT_BITS[RECOMMENDED_QUANT]!) * 10) / 10,
          estimated: true,
        },
  );
