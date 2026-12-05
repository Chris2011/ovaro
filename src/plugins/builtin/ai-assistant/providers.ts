import { reactive } from 'vue';
import { AppError } from '@/plugin-api';
import { aiFetch, check, headersOf, ndjsonFetch, ollamaRoot, toAiError } from './http';

export type ProviderId = 'ollama' | 'lmstudio' | 'litellm' | 'custom';

/** A local AI server; every one speaks the OpenAI-compatible API (Ollama under `/v1`). Texts are i18n keys. */
export interface ProviderInfo {
  id: ProviderId;
  name: string;
  baseUrl: string;
  needsKey: boolean;
  blurb: string;
  setup: string[];
}

const P = 'ai-assistant.providers';
export const PROVIDERS: ProviderInfo[] = [
  {
    id: 'ollama',
    name: `${P}.ollama.name`,
    baseUrl: 'http://localhost:11434/v1',
    needsKey: false,
    blurb: `${P}.ollama.blurb`,
    setup: [`${P}.ollama.setup1`, `${P}.ollama.setup2`, `${P}.ollama.setup3`],
  },
  {
    id: 'lmstudio',
    name: `${P}.lmstudio.name`,
    baseUrl: 'http://localhost:1234/v1',
    needsKey: false,
    blurb: `${P}.lmstudio.blurb`,
    setup: [`${P}.lmstudio.setup1`, `${P}.lmstudio.setup2`, `${P}.testConnection`],
  },
  {
    id: 'litellm',
    name: `${P}.litellm.name`,
    baseUrl: 'http://localhost:4000/v1',
    needsKey: false,
    blurb: `${P}.litellm.blurb`,
    setup: [`${P}.litellm.setup1`, `${P}.litellm.setup2`, `${P}.testConnection`],
  },
  {
    id: 'custom',
    name: `${P}.custom.name`,
    baseUrl: 'http://localhost:8000/v1',
    needsKey: false,
    blurb: `${P}.custom.blurb`,
    setup: [`${P}.custom.setup1`, `${P}.testConnection`],
  },
];
export const providerInfo = (id: ProviderId) => PROVIDERS.find((provider) => provider.id === id) ?? PROVIDERS[0]!;

/** The assistant's settings, kept in the plugin's storage. */
export interface AiConfig {
  provider: ProviderId;
  baseUrl: string;
  apiKey: string;
  model: string;
  configured: boolean;
}
export const DEFAULT_CONFIG: AiConfig = { provider: 'ollama', baseUrl: PROVIDERS[0]!.baseUrl, apiKey: '', model: '', configured: false };
/** Settings of an older version, or of a provider that is gone, start over. */
export const normalizeConfig = (stored: AiConfig): AiConfig =>
  PROVIDERS.some((p) => p.id === stored?.provider) ? { ...DEFAULT_CONFIG, ...stored } : { ...DEFAULT_CONFIG };

/** The models the server offers, sorted. Throws an AppError when it cannot be reached. */
export async function listModels(config: AiConfig): Promise<string[]> {
  try {
    const response = await check(await aiFetch(`${config.baseUrl.replace(/\/$/, '')}/models`, { headers: headersOf(config) }));
    const data = (await response.json()) as { data?: { id?: string; name?: string }[]; models?: { id?: string; name?: string }[] };
    return (data.data ?? data.models ?? [])
      .map((model) => model.id ?? model.name ?? '')
      .filter(Boolean)
      .sort();
  } catch (error) {
    throw toAiError(error);
  }
}

/** Model names as Ollama compares them: case does not matter, ":latest" is the default tag. */
export const normModel = (name: string) => name.toLowerCase().replace(/:latest$/, '');
/** "qwen3:8b-q8_0" → "Q8_0", "…-fp16" → "F16"; null when the name does not say. */
export function quantFromName(name: string): string | null {
  const match = /[:-](i?q\d[a-z0-9_]*|bf16|fp16|f16|f32)$/i.exec(name);
  return match ? match[1]!.toUpperCase().replace(/^FP16$/, 'F16') : null;
}

/** The quantization of every installed model (Ollama only tells it): normalized name → "Q4_K_M". */
export async function listQuants(config: AiConfig): Promise<Record<string, string>> {
  if (config.provider !== 'ollama') {
    return {};
  }
  try {
    const tags = (await (await aiFetch(`${ollamaRoot(config)}/api/tags`)).json()) as {
      models?: { name: string; details?: { quantization_level?: string } }[];
    };
    const quants: Record<string, string> = {};
    for (const model of tags.models ?? []) {
      const level = model.details?.quantization_level;
      const quant = level && level !== 'unknown' ? level.toUpperCase() : quantFromName(model.name);
      if (quant) {
        quants[normModel(model.name)] = quant;
      }
    }
    return quants;
  } catch {
    return {};
  }
}

/** A running model download through Ollama. `status` is an i18n key. */
export interface PullProgress {
  status: string;
  phase: 'start' | 'download' | 'verify' | 'done';
  /** Bytes over all layers. */
  completed: number;
  total: number;
  /** 0..1 */
  share: number;
  /** Bytes per second, smoothed. */
  speed: number;
  /** Seconds left; null while unknown. */
  eta: number | null;
}

const PULL_STATUS: [RegExp, string, PullProgress['phase']][] = [
  [/^pulling manifest/, 'manifest', 'start'],
  [/^pulling /, 'download', 'download'],
  [/^verifying/, 'verify', 'verify'],
  [/^writing manifest/, 'write', 'verify'],
  [/^success/, 'done', 'done'],
];
const pullKey = (key: string) => `ai-assistant.pull.${key}`;
/**
 * Ollama reports every few seconds. Silence this long means something between Ollama and the browser (a virus scanner,
 * a web filter) holds the stream back – Ollama keeps downloading anyway.
 */
const PULL_SILENT_MS = 15_000;

/** Downloads a model through Ollama (POST /api/pull): adds up all layers, estimates speed and time left. */
export async function pullModel(config: AiConfig, name: string, onProgress: (progress: PullProgress) => void, signal?: AbortSignal) {
  let last: PullProgress = { status: pullKey('start'), phase: 'start', completed: 0, total: 0, share: 0, speed: 0, eta: null };
  let silence: ReturnType<typeof setTimeout> | undefined;
  const watchSilence = () => {
    clearTimeout(silence);
    silence = setTimeout(() => onProgress({ ...last, status: pullKey('buffered'), speed: 0, eta: null }), PULL_SILENT_MS);
  };
  const report = (progress: PullProgress) => {
    last = progress;
    onProgress(progress);
    watchSilence();
  };
  watchSilence();
  try {
    const response = await check(
      await ndjsonFetch(`${ollamaRoot(config)}/api/pull`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: name, stream: true }),
        signal,
      }),
    );
    if (!response.body) {
      throw new AppError('ai-assistant.failed', 'No answer', { detail: 'No answer' });
    }
    await readPullStream(response.body.getReader(), report);
  } finally {
    clearTimeout(silence);
  }
}

async function readPullStream(reader: ReadableStreamDefaultReader<Uint8Array>, report: (progress: PullProgress) => void) {
  const layers = new Map<string, { completed: number; total: number }>();
  const decoder = new TextDecoder();
  let buffer = '';
  let speed = 0;
  let lastTime = performance.now();
  let lastBytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      return;
    }
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const raw of lines) {
      // the dev proxy sends each line as a server-sent event
      const line = raw.trim().replace(/^data: ?/, '');
      if (!line) {
        continue;
      }
      const data = JSON.parse(line) as { error?: string; status?: string; digest?: string; completed?: number; total?: number };
      if (data.error) {
        throw new AppError('ai-assistant.failed', data.error, { detail: data.error });
      }
      if (data.digest && data.total) {
        layers.set(data.digest, { completed: data.completed ?? 0, total: data.total });
      }
      let completed = 0;
      let total = 0;
      for (const layer of layers.values()) {
        completed += layer.completed;
        total += layer.total;
      }
      const now = performance.now();
      const elapsed = (now - lastTime) / 1000;
      if (elapsed >= 0.5) {
        const current = Math.max(0, completed - lastBytes) / elapsed;
        speed = speed ? speed * 0.7 + current * 0.3 : current;
        lastTime = now;
        lastBytes = completed;
      }
      const match = PULL_STATUS.find(([pattern]) => pattern.test(data.status ?? ''));
      const phase = match?.[2] ?? 'download';
      report({
        status: pullKey(match?.[1] ?? 'download'),
        phase,
        completed,
        total,
        share: phase === 'done' ? 1 : total ? completed / total : 0,
        speed,
        eta: speed > 0 && total ? (total - completed) / speed : null,
      });
    }
  }
}

/** Running downloads by model name – outside the wizard, so they go on when it is closed. */
export const downloads = reactive<Record<string, PullProgress & { error?: AppError; abort: AbortController }>>({});

/** Downloads a model; true when it is installed now, false when cancelled, failed (error in `downloads`) or running. */
export async function startDownload(config: AiConfig, name: string): Promise<boolean> {
  if (downloads[name] && !downloads[name].error) {
    return false;
  }
  const abort = new AbortController();
  downloads[name] = { status: pullKey('start'), phase: 'start', completed: 0, total: 0, share: 0, speed: 0, eta: null, abort };
  try {
    await pullModel({ ...config }, name, (progress) => Object.assign(downloads[name]!, progress), abort.signal);
    delete downloads[name];
    return true;
  } catch (error) {
    if (abort.signal.aborted) {
      delete downloads[name];
    } else {
      downloads[name]!.error = toAiError(error);
    }
    return false;
  }
}
export const cancelDownload = (name: string) => downloads[name]?.abort.abort();
