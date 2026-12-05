import { AppError } from '@/plugin-api';

/**
 * Model search on Hugging Face (public read-only API, no account). Only GGUF repositories are listed: Ollama downloads
 * them straight as `hf.co/<repo>:<quantization>`. The search is the only step that goes to the internet – the
 * downloaded model runs on this computer.
 */
const API = 'https://huggingface.co/api/models';

export interface HfModel {
  id: string;
  author: string;
  downloads: number;
  likes: number;
  updated: number;
  /** The maker wants a Hugging Face login first – Ollama cannot download it then. */
  gated: boolean;
  license?: string;
  /** Billions of parameters (from the name or the GGUF metadata), null when unknown. */
  params: number | null;
  /** Mixture of experts: billions working per token ("30B-A3B" → 3) – that decides the speed. */
  active: number | null;
  /** False for image or 3D generators: GGUF too, but nothing to chat with. */
  chat: boolean;
  /** Published by the maker of the model, not a copy by someone else. */
  official: boolean;
}

export interface HfQuant {
  quant: string;
  file: string;
  size: number;
  /** The name Ollama downloads and runs it under. */
  ollamaName: string;
}

export interface HfDetail {
  quants: HfQuant[];
  params?: number;
  context?: number;
  arch?: string;
  /** Files split in parts – Ollama cannot download those. */
  split: number;
}

export type HfSort = 'downloads' | 'trendingScore' | 'likes' | 'lastModified';

/** Hugging Face pipelines Ollama can chat with (none given: unknown, so worth a try). */
const CHAT_PIPELINES = new Set(['text-generation', 'image-text-to-text', 'text2text-generation', 'conversational']);
/** Tags and names of image, video and 3D generators that are published as GGUF as well. */
const NOT_CHAT_TAGS = new Set([
  'image-to-3d',
  'text-to-3d',
  'text-to-image',
  'image-to-image',
  'image-to-video',
  'text-to-video',
  'diffusers',
]);
const NOT_CHAT_NAME = /trellis|hunyuan-?3d|triposr|instantmesh|stable-?diffusion|sdxl|flux|wan2/i;
/**
 * Makers that publish GGUF files of their own models (ggml-org: the llama.cpp team). A fixed list on purpose: the
 * `base_model` tag would make every copy that names its source "official".
 */
const OFFICIAL_AUTHORS = new Set(
  [
    'Qwen',
    'google',
    'microsoft',
    'meta-llama',
    'mistralai',
    'deepseek-ai',
    'ibm-granite',
    'nvidia',
    'HuggingFaceTB',
    'allenai',
    'LiquidAI',
    'openai',
    'zai-org',
    'tiiuae',
    'CohereLabs',
    'internlm',
    'openbmb',
    'tencent',
    'ggml-org',
  ].map((author) => author.toLowerCase()),
);

const isChat = (id: string, pipeline: string | undefined, tags: string[]) =>
  (!pipeline || CHAT_PIPELINES.has(pipeline)) && !tags.some((tag) => NOT_CHAT_TAGS.has(tag)) && !NOT_CHAT_NAME.test(id);

/** Parameters from the repository name: "Qwen3-30B-A3B-GGUF" → 30 (the active part "A3B" does not count). */
export function paramsFromName(id: string): number | null {
  const match = /(?<![A-Za-z])(\d+(?:\.\d+)?)[Bb](?![A-Za-z])/.exec(id.split('/').pop() ?? id);
  return match ? parseFloat(match[1]!) : null;
}
/** The active parameters of a mixture of experts: "Qwen3-30B-A3B" → 3. */
export function activeParams(id: string): number | null {
  const match = /(?<![A-Za-z])A(\d+(?:\.\d+)?)B(?![A-Za-z])/.exec(id.split('/').pop() ?? id);
  return match ? parseFloat(match[1]!) : null;
}
/** Name and metadata can both be off (a bundled draft model, say): the larger one is the real size. */
function bestParams(id: string, ggufTotal?: number): number | null {
  const fromName = paramsFromName(id);
  const fromFile = ggufTotal ? Math.round(ggufTotal / 1e8) / 10 : null;
  return fromName == null ? fromFile : fromFile == null ? fromName : Math.max(fromName, fromFile);
}

async function get<T>(url: URL | string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { signal });
  } catch (error) {
    if (signal?.aborted) {
      throw error;
    }
    throw new AppError('ai-assistant.hfOffline', String(error));
  }
  if (!response.ok) {
    throw new AppError('ai-assistant.hfFailed', `HTTP ${response.status}`, { status: response.status });
  }
  return (await response.json()) as T;
}

interface ApiModel {
  id?: string;
  modelId?: string;
  author?: string;
  downloads?: number;
  likes?: number;
  lastModified?: string;
  createdAt?: string;
  gated?: boolean | string;
  tags?: string[];
  pipeline_tag?: string;
  gguf?: { total?: number; context_length?: number; architecture?: string };
}

/** GGUF models on Hugging Face matching `query`; those of the makers themselves first, else in the order sorted. */
export async function searchModels(query: string, sort: HfSort = 'downloads', signal?: AbortSignal): Promise<HfModel[]> {
  const url = new URL(API);
  if (query.trim()) {
    url.searchParams.set('search', query.trim());
  }
  url.searchParams.set('filter', 'gguf');
  url.searchParams.set('sort', sort);
  url.searchParams.set('direction', '-1');
  url.searchParams.set('limit', '100');
  for (const field of ['gguf', 'downloads', 'likes', 'lastModified', 'gated', 'tags', 'pipeline_tag', 'author']) {
    url.searchParams.append('expand[]', field);
  }
  const models = (await get<ApiModel[]>(url, signal)).map((model): HfModel => {
    const id = model.id ?? model.modelId ?? '';
    const author = model.author ?? id.split('/')[0] ?? '';
    const tags = model.tags ?? [];
    return {
      id,
      author,
      downloads: model.downloads ?? 0,
      likes: model.likes ?? 0,
      updated: Date.parse(model.lastModified ?? model.createdAt ?? '') || 0,
      gated: !!model.gated,
      license: tags.find((tag) => tag.startsWith('license:'))?.slice(8),
      params: bestParams(id, model.gguf?.total),
      active: activeParams(id),
      chat: isChat(id, model.pipeline_tag, tags),
      official: OFFICIAL_AUTHORS.has(author.toLowerCase()),
    };
  });
  return [...models.filter((m) => m.official), ...models.filter((m) => !m.official)];
}

/** "Qwen2.5-3B-Instruct-Q4_K_M.gguf" → "Q4_K_M". */
const QUANT_FILE = /[-._]((?:I?Q\d[A-Z0-9_]*)|BF16|F16|F32)\.gguf$/i;

/** The files of a repository, one per quantization (smallest first), and what the model says about itself. */
export async function modelDetail(id: string, signal?: AbortSignal): Promise<HfDetail> {
  const data = await get<ApiModel & { siblings?: { rfilename: string; size?: number }[] }>(`${API}/${id}?blobs=true`, signal);
  let split = 0;
  const quants = new Map<string, HfQuant>();
  for (const file of data.siblings ?? []) {
    const name = file.rfilename;
    if (!name.toLowerCase().endsWith('.gguf') || /mmproj/i.test(name)) {
      continue; // not a model, or the picture part of a vision model
    }
    if (/-\d{5}-of-\d{5}\.gguf$/i.test(name)) {
      split++;
      continue;
    }
    const quant = QUANT_FILE.exec(name)?.[1]?.toUpperCase();
    if (quant && !quants.has(quant)) {
      quants.set(quant, { quant, file: name, size: file.size ?? 0, ollamaName: `hf.co/${id}:${quant}` });
    }
  }
  return {
    quants: [...quants.values()].sort((a, b) => a.size - b.size),
    params: data.gguf?.total,
    context: data.gguf?.context_length,
    arch: data.gguf?.architecture,
    split,
  };
}

/**
 * How fast a file runs on a computer without a graphics card (its size is about the memory it needs). `share`: the
 * part of the parameters a mixture of experts computes with per token.
 */
export function speedClass(fileBytes: number, share = 1): 'fast' | 'mid' | 'slow' {
  // the whole file has to fit into memory – beyond about 24 GB most computers swap
  if (fileBytes >= 24e9) {
    return 'slow';
  }
  const bytes = fileBytes * share;
  return bytes < 2.5e9 ? 'fast' : bytes < 6e9 ? 'mid' : 'slow';
}
/** Mixture of experts: the share of the parameters that works per token. */
export const activeShare = (model: HfModel) => (model.active && model.params ? model.active / model.params : 1);
/** Up to 4B fast, up to 9B fine, bigger slow without a graphics card. */
export const paramClass = (billions: number): 'fast' | 'mid' | 'slow' => (billions <= 4 ? 'fast' : billions <= 9 ? 'mid' : 'slow');
