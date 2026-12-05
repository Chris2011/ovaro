import { afterEach, describe, expect, it, vi } from 'vitest';
import { MODEL_PRESETS, presetVariants } from '@/plugins/builtin/ai-assistant/presets';
import {
  DEFAULT_CONFIG,
  downloads,
  listModels,
  listQuants,
  normalizeConfig,
  normModel,
  quantFromName,
  startDownload,
  type AiConfig,
} from '@/plugins/builtin/ai-assistant/providers';

const ollama: AiConfig = { ...DEFAULT_CONFIG, model: 'qwen3:8b', configured: true };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
/** A streamed answer, one line per chunk, as Ollama sends it. */
const ndjson = (lines: object[]) =>
  new Response(
    new ReadableStream({
      start(controller) {
        lines.forEach((line) => controller.enqueue(new TextEncoder().encode(`${JSON.stringify(line)}\n`)));
        controller.close();
      },
    }),
  );

afterEach(() => vi.unstubAllGlobals());

describe('AI providers', () => {
  it('lists the models of an OpenAI-compatible server, sorted', async () => {
    const fetch = vi.fn(async () => json({ data: [{ id: 'qwen3:8b' }, { id: 'llama3.1:8b' }] }));
    vi.stubGlobal('fetch', fetch);
    expect(await listModels({ ...ollama, apiKey: 'k' })).toEqual(['llama3.1:8b', 'qwen3:8b']);
    expect(fetch).toHaveBeenCalledWith('http://localhost:11434/v1/models', {
      headers: expect.objectContaining({ Authorization: 'Bearer k' }),
    });
  });

  it('turns failures into AppErrors: not reachable, not found, an error answer', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    );
    // in the tests the dev proxy is tried next – it fails the same way
    await expect(listModels(ollama)).rejects.toMatchObject({ code: 'ai-assistant.unreachable' });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json({}, 404)),
    );
    await expect(listModels(ollama)).rejects.toMatchObject({ code: 'ai-assistant.notFound' });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('bad key', { status: 401 })),
    );
    await expect(listModels(ollama)).rejects.toMatchObject({ code: 'ai-assistant.failed', params: { detail: 'HTTP 401: bad key' } });
  });

  it('reads the quantizations from Ollama, else from the name', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        json({
          models: [
            { name: 'qwen3:8b', details: { quantization_level: 'Q4_K_M' } },
            { name: 'hf.co/x/y-GGUF:Q8_0', details: { quantization_level: 'unknown' } },
          ],
        }),
      ),
    );
    expect(await listQuants(ollama)).toEqual({ 'qwen3:8b': 'Q4_K_M', 'hf.co/x/y-gguf:q8_0': 'Q8_0' });
    expect(await listQuants({ ...ollama, provider: 'lmstudio' })).toEqual({});
    expect(quantFromName('qwen2.5:7b-instruct-q5_K_M')).toBe('Q5_K_M');
    expect(quantFromName('llama3.1:8b-instruct-fp16')).toBe('F16');
    expect(quantFromName('qwen3:8b')).toBeNull();
    expect(normModel('Qwen3:8B:latest')).toBe('qwen3:8b');
  });

  it('offers each preset in several quantizations with the Ollama tag and an estimated size', () => {
    const variants = presetVariants(MODEL_PRESETS.find((p) => p.id === 'qwen2.5:7b')!);
    expect(variants.find((v) => v.quant === 'Q4_K_M')).toEqual({ quant: 'Q4_K_M', name: 'qwen2.5:7b', size: 4.7, estimated: false });
    expect(variants.find((v) => v.quant === 'Q8_0')).toMatchObject({ name: 'qwen2.5:7b-instruct-q8_0', estimated: true });
    expect(variants.find((v) => v.quant === 'F16')!.name).toBe('qwen2.5:7b-instruct-fp16');
  });

  it('starts over with settings of an unknown provider', () => {
    expect(normalizeConfig({ ...ollama, provider: 'gone' as AiConfig['provider'] })).toEqual(DEFAULT_CONFIG);
    expect(normalizeConfig(ollama)).toEqual(ollama);
  });

  it('downloads a model through Ollama, adding up the layers', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        ndjson([
          { status: 'pulling manifest' },
          { status: 'pulling a', digest: 'a', total: 100, completed: 50 },
          { status: 'pulling b', digest: 'b', total: 100, completed: 100 },
          { status: 'success' },
        ]),
      ),
    );
    expect(await startDownload(ollama, 'qwen3:8b')).toBe(true);
    expect(downloads['qwen3:8b']).toBeUndefined();

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ndjson([{ error: 'pull model manifest: file does not exist' }])),
    );
    expect(await startDownload(ollama, 'nope:1b')).toBe(false);
    expect(downloads['nope:1b']!.error).toMatchObject({ code: 'ai-assistant.failed' });
    delete downloads['nope:1b'];
  });
});
