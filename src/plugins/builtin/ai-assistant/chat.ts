import { AppError } from '@/plugin-api';
import { aiFetch, check, headersOf, ndjsonFetch, ollamaRoot, toAiError } from './http';
import type { AiConfig } from './providers';

/** A tool the model wants to use: which one (`name`) with which arguments; `id` links its result to it. */
export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

/** A message as the model sees it: an answer may ask for tools, a `tool` message brings a tool's result. */
export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  toolCalls?: ToolCall[];
  /** For `tool` messages: the call this result answers. */
  toolCall?: { id: string; name: string };
}

/** A tool the model may use (a function call): name, what it does, and its parameters as a JSON Schema. */
export interface ToolSpec {
  name: string;
  description: string;
  parameters: object;
}

/** A piece of the answer: what it says, or what a thinking model thinks before (shown folded). */
export interface Delta {
  text?: string;
  thinking?: string;
}

export interface ChatOptions {
  /** Ollama's context window in tokens – its default (2048) forgets a longer conversation. */
  contextSize?: number;
  temperature?: number;
  tools?: ToolSpec[];
}

/** Calls `onLine` for every line of a streamed answer, without the server-sent event prefix. */
async function readLines(body: ReadableStream<Uint8Array>, onLine: (line: string) => void): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    buffer += done ? '' : decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = done ? '' : (lines.pop() ?? '');
    lines
      .map((line) => line.trim().replace(/^data: ?/, ''))
      .filter(Boolean)
      .forEach(onLine);
    if (done) {
      return;
    }
  }
}

/** Arguments come as an object (Ollama) or as JSON text (OpenAI); text that is no JSON object gives none. */
function argumentsOf(raw: unknown): Record<string, unknown> {
  if (typeof raw !== 'string') {
    return raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  }
  try {
    const parsed: unknown = JSON.parse(raw || '{}');
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
let callCount = 0;
const callId = () => `call_${Date.now().toString(36)}_${callCount++}`;

/** Ollama's own chat API: the only one that sets the context window; thinking models send their thoughts apart. */
async function chatOllama(
  config: AiConfig,
  messages: ChatMessage[],
  onDelta: (delta: Delta) => void,
  signal: AbortSignal,
  options: ChatOptions,
): Promise<ToolCall[]> {
  const toOllama = (m: ChatMessage) =>
    m.role === 'tool'
      ? { role: 'tool', content: m.content, tool_name: m.toolCall?.name }
      : {
          role: m.role,
          content: m.content,
          ...(m.toolCalls?.length ? { tool_calls: m.toolCalls.map((c) => ({ function: { name: c.name, arguments: c.arguments } })) } : {}),
        };
  const response = await check(
    await ndjsonFetch(`${ollamaRoot(config)}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        model: config.model,
        stream: true,
        messages: messages.map(toOllama),
        ...(options.tools?.length ? { tools: options.tools.map((tool) => ({ type: 'function', function: tool })) } : {}),
        options: { num_ctx: options.contextSize ?? 8192, ...(options.temperature == null ? {} : { temperature: options.temperature }) },
      }),
    }),
  );
  const calls: ToolCall[] = [];
  await readLines(response.body!, (line) => {
    const data = JSON.parse(line) as {
      error?: string;
      message?: { content?: string; thinking?: string; tool_calls?: { id?: string; function?: { name?: string; arguments?: unknown } }[] };
    };
    if (data.error) {
      throw new AppError('ai-assistant.failed', data.error, { detail: data.error });
    }
    if (data.message?.content || data.message?.thinking) {
      onDelta({ text: data.message.content || undefined, thinking: data.message.thinking || undefined });
    }
    for (const call of data.message?.tool_calls ?? []) {
      if (call.function?.name) {
        calls.push({ id: call.id || callId(), name: call.function.name, arguments: argumentsOf(call.function.arguments) });
      }
    }
  });
  return calls;
}

/** The OpenAI-compatible chat API (LM Studio, LiteLLM, own servers): server-sent events; tool calls come in pieces. */
async function chatOpenAi(
  config: AiConfig,
  messages: ChatMessage[],
  onDelta: (delta: Delta) => void,
  signal: AbortSignal,
  options: ChatOptions,
): Promise<ToolCall[]> {
  const toOpenAi = (m: ChatMessage) =>
    m.role === 'tool'
      ? { role: 'tool', content: m.content, tool_call_id: m.toolCall?.id }
      : {
          role: m.role,
          content: m.content,
          ...(m.toolCalls?.length
            ? {
                tool_calls: m.toolCalls.map((c) => ({
                  id: c.id,
                  type: 'function',
                  function: { name: c.name, arguments: JSON.stringify(c.arguments) },
                })),
              }
            : {}),
        };
  const response = await check(
    await aiFetch(`${config.baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: headersOf(config),
      signal,
      body: JSON.stringify({
        model: config.model,
        stream: true,
        temperature: options.temperature ?? 0.5,
        messages: messages.map(toOpenAi),
        ...(options.tools?.length ? { tools: options.tools.map((tool) => ({ type: 'function', function: tool })) } : {}),
      }),
    }),
  );
  // each call arrives in pieces, numbered by `index`: the name first, the arguments as JSON text bit by bit
  const pieces: { id: string; name: string; arguments: string }[] = [];
  type OpenAiDelta = {
    content?: string;
    reasoning_content?: string;
    tool_calls?: { index?: number; id?: string; function?: { name?: string; arguments?: string } }[];
  };
  await readLines(response.body!, (line) => {
    if (line === '[DONE]') {
      return;
    }
    let delta: OpenAiDelta | undefined;
    try {
      delta = (JSON.parse(line) as { choices?: { delta?: OpenAiDelta }[] }).choices?.[0]?.delta;
    } catch {
      return; // a comment or keep-alive line
    }
    if (delta?.content || delta?.reasoning_content) {
      onDelta({ text: delta.content || undefined, thinking: delta.reasoning_content || undefined });
    }
    for (const piece of delta?.tool_calls ?? []) {
      const call = (pieces[piece.index ?? 0] ??= { id: '', name: '', arguments: '' });
      call.id ||= piece.id ?? '';
      call.name += piece.function?.name ?? '';
      call.arguments += piece.function?.arguments ?? '';
    }
  });
  return pieces.filter((p) => p?.name).map((p) => ({ id: p.id || callId(), name: p.name, arguments: argumentsOf(p.arguments) }));
}

/**
 * Streams an answer of the configured model and gives back the tools it asks for (none without `options.tools`).
 * Failures come as AppErrors, a stop as an AbortError.
 */
export async function chat(
  config: AiConfig,
  messages: ChatMessage[],
  onDelta: (delta: Delta) => void,
  signal: AbortSignal,
  options: ChatOptions = {},
): Promise<ToolCall[]> {
  try {
    return await (config.provider === 'ollama' ? chatOllama : chatOpenAi)(config, messages, onDelta, signal, options);
  } catch (error) {
    throw signal.aborted ? error : toAiError(error);
  }
}

/**
 * Thinking models that put their thoughts into the text (`<think>…</think>` before the answer): splits them off. While
 * the answer streams, text after an opening tag without a closing one is still thought.
 */
export function splitThinking(raw: string): { thinking: string; text: string } {
  const start = raw.indexOf('<think>');
  const end = raw.indexOf('</think>');
  if (end >= 0) {
    return { thinking: raw.slice(start >= 0 && start < end ? start + 7 : 0, end).trim(), text: raw.slice(end + 8).trimStart() };
  }
  if (start >= 0 && !raw.slice(0, start).trim()) {
    return { thinking: raw.slice(start + 7).trim(), text: '' };
  }
  return { thinking: '', text: raw };
}
