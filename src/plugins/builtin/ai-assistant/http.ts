import { AppError } from '@/plugin-api';
import type { AiConfig } from './providers';

/**
 * The dev server forwards requests the browser may not send itself (a server without CORS headers) – `/__ai_proxy`,
 * development only (server/proxy.ts).
 */
const proxyFetch = (url: string, init: RequestInit) => {
  const headers = new Headers(init.headers);
  headers.set('x-ai-target', url);
  return fetch('/__ai_proxy', { ...init, headers });
};
export async function aiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (error) {
    if (!import.meta.env.DEV || init.signal?.aborted) {
      throw error;
    }
    return proxyFetch(url, init);
  }
}
/**
 * Ollama's own streams (application/x-ndjson): web filters such as Sophos hold them back until they are complete, so
 * no progress shows. In development the proxy relabels them as server-sent events, which those filters pass.
 */
export const ndjsonFetch = (url: string, init: RequestInit) => (import.meta.env.DEV ? proxyFetch(url, init) : aiFetch(url, init));

export const headersOf = (config: AiConfig): Record<string, string> => ({
  'Content-Type': 'application/json',
  ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
});
/** Ollama's own API: the base URL without `/v1`. */
export const ollamaRoot = (config: AiConfig) => config.baseUrl.replace(/\/v1\/?$/, '');

/** A failed request as an AppError: not reachable (no server, or CORS), unknown model, or the server's answer. */
export function toAiError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }
  const message = error instanceof Error ? error.message : String(error);
  return /Failed to fetch|NetworkError|Load failed/i.test(message)
    ? new AppError('ai-assistant.unreachable', message)
    : new AppError('ai-assistant.failed', message, { detail: message });
}
export async function check(response: Response): Promise<Response> {
  if (response.status === 404) {
    throw new AppError('ai-assistant.notFound', 'HTTP 404');
  }
  if (!response.ok) {
    const detail = `HTTP ${response.status}: ${(await response.text()).slice(0, 200)}`;
    throw new AppError('ai-assistant.failed', detail, { detail });
  }
  return response;
}
