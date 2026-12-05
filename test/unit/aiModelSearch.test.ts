import { afterEach, describe, expect, it, vi } from 'vitest';
import { activeParams, modelDetail, paramsFromName, searchModels, speedClass } from '@/plugins/builtin/ai-assistant/search/hfSearch';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
afterEach(() => vi.unstubAllGlobals());

describe('Hugging Face model search', () => {
  it('asks for GGUF models and lists those of the makers first', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        json([
          { id: 'someone/Qwen2.5-7B-Instruct-GGUF', downloads: 900, tags: ['license:apache-2.0'], pipeline_tag: 'text-generation' },
          { id: 'Qwen/Qwen3-30B-A3B-GGUF', author: 'Qwen', downloads: 500, gguf: { total: 30.5e9 }, gated: 'manual' },
          { id: 'x/TRELLIS-image-GGUF', tags: ['image-to-3d'] },
        ]),
      ),
    );
    const models = await searchModels('qwen', 'likes');
    const url = new URL(String(vi.mocked(fetch).mock.calls[0]![0]));
    expect(Object.fromEntries(['search', 'filter', 'sort'].map((key) => [key, url.searchParams.get(key)]))).toEqual({
      search: 'qwen',
      filter: 'gguf',
      sort: 'likes',
    });
    expect(models.map((m) => m.id)).toEqual(['Qwen/Qwen3-30B-A3B-GGUF', 'someone/Qwen2.5-7B-Instruct-GGUF', 'x/TRELLIS-image-GGUF']);
    expect(models[0]).toMatchObject({ official: true, params: 30.5, active: 3, gated: true, chat: true });
    expect(models[1]).toMatchObject({ official: false, params: 7, license: 'apache-2.0' });
    expect(models[2]).toMatchObject({ chat: false });
  });

  it('lists one file per quantization, smallest first, without split files and picture parts', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        json({
          siblings: [
            { rfilename: 'qwen3-4b-Q8_0.gguf', size: 4.3e9 },
            { rfilename: 'qwen3-4b-Q4_K_M.gguf', size: 2.5e9 },
            { rfilename: 'mmproj-qwen3-4b-F16.gguf', size: 0.6e9 },
            { rfilename: 'big/qwen3-4b-F16-00001-of-00002.gguf', size: 5e9 },
            { rfilename: 'README.md', size: 1e3 },
          ],
          gguf: { total: 4.02e9, context_length: 40960, architecture: 'qwen3' },
        }),
      ),
    );
    const detail = await modelDetail('Qwen/Qwen3-4B-GGUF');
    expect(detail.quants.map((q) => [q.quant, q.ollamaName])).toEqual([
      ['Q4_K_M', 'hf.co/Qwen/Qwen3-4B-GGUF:Q4_K_M'],
      ['Q8_0', 'hf.co/Qwen/Qwen3-4B-GGUF:Q8_0'],
    ]);
    expect(detail).toMatchObject({ split: 1, context: 40960, arch: 'qwen3' });
  });

  it('says when Hugging Face cannot be reached or refuses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    );
    await expect(searchModels('x')).rejects.toMatchObject({ code: 'ai-assistant.hfOffline' });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json({}, 429)),
    );
    await expect(searchModels('x')).rejects.toMatchObject({ code: 'ai-assistant.hfFailed', params: { status: 429 } });
  });

  it('reads sizes from names and guesses the speed without a graphics card', () => {
    expect(paramsFromName('Qwen/Qwen3-30B-A3B-GGUF')).toBe(30);
    expect(paramsFromName('bartowski/Llama-3.2-1B-Instruct-GGUF')).toBe(1);
    expect(paramsFromName('x/model-GGUF')).toBeNull();
    expect(activeParams('Qwen/Qwen3-30B-A3B-GGUF')).toBe(3);
    expect(activeParams('Qwen/Qwen3-4B-GGUF')).toBeNull();
    expect(speedClass(2e9)).toBe('fast');
    expect(speedClass(4.7e9)).toBe('mid');
    expect(speedClass(9e9)).toBe('slow');
    // a mixture of experts computes with a tenth of it – but 25 GB still have to fit into memory
    expect(speedClass(18e9, 0.1)).toBe('fast');
    expect(speedClass(25e9, 0.1)).toBe('slow');
  });
});
