import { afterEach, describe, expect, it, vi } from 'vitest';
import { shallowRef } from 'vue';
import { type CommandInfo, type PluginStorage, type Result } from '@/plugin-api';
import { chat, splitThinking, type Delta } from '@/plugins/builtin/ai-assistant/chat';
import { createConversation, type Actions } from '@/plugins/builtin/ai-assistant/conversation';
import { createHistory, groupByDay, type ChatSession } from '@/plugins/builtin/ai-assistant/history';
import { DEFAULT_CONFIG, type AiConfig } from '@/plugins/builtin/ai-assistant/providers';

const ollama: AiConfig = { ...DEFAULT_CONFIG, model: 'qwen3:8b', configured: true };
const lmStudio: AiConfig = { ...ollama, provider: 'lmstudio', baseUrl: 'http://localhost:1234/v1' };
/** A streamed answer, `chunks` as they arrive (a line may be cut between two). */
const stream = (chunks: string[]) =>
  new Response(
    new ReadableStream({
      start(controller) {
        chunks.forEach((chunk) => controller.enqueue(new TextEncoder().encode(chunk)));
        controller.close();
      },
    }),
  );
const lines = (...objects: object[]) => objects.map((o) => `${JSON.stringify(o)}\n`);
function memoryStorage(initial: Record<string, unknown> = {}): PluginStorage & { data: Record<string, unknown> } {
  const data = { ...initial };
  return {
    data,
    get: async <T>(key: string, fallback: T) => (key in data ? (structuredClone(data[key]) as T) : fallback),
    set: async (key, value) => void (data[key] = value),
    delete: async (key) => void delete data[key],
    keys: async () => Object.keys(data),
  };
}

/** Ovaro's side for the assistant: two commands, a project whose fingerprint changes when the tempo is set. */
function fakeActions() {
  const project = { bpm: 120 };
  const ran: { command: string; arguments: Record<string, unknown> }[][] = [];
  const info = (id: string, readOnly: boolean): CommandInfo => ({
    id,
    title: id,
    description: id,
    params: { type: 'object', properties: {} },
    remote: true,
    readOnly,
    enabled: true,
  });
  const actions: Actions = {
    list: () => [info('project.get', true), info('metronome-ui.setTempo', false), { ...info('library.add', false), remote: false }],
    run: async (calls) => {
      ran.push(calls);
      return calls.map((call): Result<unknown> => {
        if (call.command === 'metronome-ui.setTempo') {
          project.bpm = Number(call.arguments.bpm);
          return { ok: true, value: undefined };
        }
        return { ok: true, value: project };
      });
    },
    fingerprint: () => JSON.stringify(project),
    undo: async () => void (project.bpm = 120),
    // the help knows about tuning only
    help: (question, limit) =>
      question.includes('tune')
        ? [
            { kind: 'faq' as const, id: 'tuner.how', title: 'How do I tune?', text: 'Open the tuner and play a string.' },
            { kind: 'glossary' as const, id: 'cent', title: 'Cent', text: 'A hundredth of a semitone.' },
          ].slice(0, limit)
        : [],
  };
  return { actions, ran, project };
}
const noActions = fakeActions().actions;

afterEach(() => vi.unstubAllGlobals());

describe('AI chat stream', () => {
  it('reads Ollama: text and thoughts apart, also when a line is cut between chunks', async () => {
    const answer = lines(
      { message: { content: '', thinking: 'C D E' } },
      { message: { content: 'C, F' } },
      { message: { content: ' and G' } },
    ).join('');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => stream([answer.slice(0, 30), answer.slice(30)])),
    );
    const deltas: Delta[] = [];
    await chat(ollama, [{ role: 'user', content: 'Chords in C?' }], (d) => deltas.push(d), new AbortController().signal);
    expect(deltas).toEqual([{ thinking: 'C D E' }, { text: 'C, F' }, { text: ' and G' }]);
    const body = JSON.parse((vi.mocked(fetch).mock.calls[0]![1] as RequestInit).body as string);
    expect(body).toMatchObject({ model: 'qwen3:8b', stream: true, options: { num_ctx: 8192 } });
  });

  it('reads the OpenAI-compatible events, skipping [DONE] and comments', async () => {
    const events = [
      'data: {"choices":[{"delta":{"content":"Am"}}]}\n',
      ': keep-alive\n',
      'data: {"choices":[{"delta":{"content":" Dm"}}]}\n',
      'data: [DONE]\n',
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => stream(events)),
    );
    let text = '';
    await chat(lmStudio, [], (d) => (text += d.text ?? ''), new AbortController().signal);
    expect(text).toBe('Am Dm');
    expect(vi.mocked(fetch).mock.calls[0]![0]).toBe('http://localhost:1234/v1/chat/completions');
  });

  it('turns a stream error into an AppError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => stream(lines({ error: 'model "x" not found' }))),
    );
    await expect(chat(ollama, [], () => {}, new AbortController().signal)).rejects.toMatchObject({ code: 'ai-assistant.failed' });
  });

  it('splits <think> thoughts off the text, also while they are still written', () => {
    expect(splitThinking('<think>C has no sharps</think>\n\nC, F, G')).toEqual({ thinking: 'C has no sharps', text: 'C, F, G' });
    expect(splitThinking('<think>still going')).toEqual({ thinking: 'still going', text: '' });
    expect(splitThinking('just text')).toEqual({ thinking: '', text: 'just text' });
  });
});

describe('AI chat history and conversation', () => {
  it('loads the stored chats (an interrupted answer counts as stopped) and saves a finished message at once', async () => {
    const storage = memoryStorage({
      history: {
        currentId: 'a',
        sessions: [
          {
            id: 'a',
            title: 'Hi',
            created: 1,
            updated: 1,
            model: 'm',
            turns: [{ id: 't', role: 'assistant', text: 'x', createdAt: 1, status: 'streaming' }],
          },
        ],
      },
    });
    const history = createHistory(storage);
    await history.loaded;
    expect(history.current().turns[0]!.status).toBe('stopped');

    const session = history.newSession('m');
    session.turns.push({ id: 'u', role: 'user', text: 'Which chords fit in C major?', createdAt: Date.now() });
    history.touch(session, 'm');
    expect(session.title).toBe('Which chords fit in C major?');
    expect((storage.data.history as { sessions: ChatSession[] }).sessions.map((s) => s.id)).toContain(session.id);
    history.dispose();
  });

  it('groups chats with messages by day and finds them by a word', () => {
    const at = (id: string, updated: number, text: string): ChatSession => ({
      id,
      title: text,
      created: updated,
      updated,
      model: '',
      turns: [{ id, role: 'user', text, createdAt: updated }],
    });
    const sessions = [at('a', 1, 'scales'), at('b', 3, 'chords'), at('c', 2, 'more chords'), { ...at('d', 4, ''), turns: [] }];
    const dayOf = (time: number) => (time < 2 ? 'old' : 'new');
    expect(groupByDay(sessions, '', dayOf).map((g) => [g.day, g.sessions.map((s) => s.id)])).toEqual([
      ['new', ['b', 'c']],
      ['old', ['a']],
    ]);
    expect(groupByDay(sessions, 'CHORD', dayOf).flatMap((g) => g.sessions.map((s) => s.id))).toEqual(['b', 'c']);
  });

  it('sends the question with the system prompt and the recent messages, streams the answer, and stops on request', async () => {
    const history = createHistory(memoryStorage());
    await history.loaded;
    const conversation = createConversation(shallowRef(ollama), history, () => 'de', noActions);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => stream(lines({ message: { content: '<think>hmm</think>C, F, G' } }))),
    );
    await conversation.send('Akkorde in C?');
    const [question, answer] = history.current().turns;
    expect(question).toMatchObject({ role: 'user', text: 'Akkorde in C?' });
    expect(answer).toMatchObject({ role: 'assistant', text: 'C, F, G', thinking: 'hmm', status: 'done', model: 'qwen3:8b' });
    const messages = JSON.parse((vi.mocked(fetch).mock.calls[0]![1] as RequestInit).body as string).messages;
    expect(messages[0]).toMatchObject({ role: 'system', content: expect.stringContaining('Answer in German') });

    // a stop keeps the answer as stopped; the busy flag goes back
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise<Response>((_, reject) =>
            init.signal!.addEventListener('abort', () => reject(new DOMException('stopped', 'AbortError'))),
          ),
      ),
    );
    const running = conversation.send('Und in G?');
    expect(conversation.busy.value).toBe(true);
    conversation.stop();
    await running;
    expect(conversation.busy.value).toBe(false);
    expect(history.current().turns.at(-1)).toMatchObject({ status: 'stopped' });
    const second = JSON.parse((vi.mocked(fetch).mock.calls[0]![1] as RequestInit).body as string).messages;
    expect(second.map((m: { role: string }) => m.role)).toEqual(['system', 'user', 'assistant', 'user']);
    history.dispose();
  });

  it('gives the model the help texts for the question and keeps them as the answer’s sources', async () => {
    const history = createHistory(memoryStorage());
    await history.loaded;
    const conversation = createConversation(shallowRef(ollama), history, () => 'en', noActions);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => stream(lines({ message: { content: 'Open the tuner.' } }))),
    );
    await conversation.send('How do I tune my guitar?');
    const messages = JSON.parse((vi.mocked(fetch).mock.calls[0]![1] as RequestInit).body as string).messages;
    expect(messages.map((m: { role: string }) => m.role)).toEqual(['system', 'system', 'user']);
    expect(messages[1].content).toContain('[1] How do I tune?: Open the tuner and play a string.');
    expect(messages[1].content).toContain('[2] Cent: A hundredth of a semitone.');
    expect(history.current().turns.at(-1)!.sources).toEqual([
      { kind: 'faq', id: 'tuner.how', title: 'How do I tune?' },
      { kind: 'glossary', id: 'cent', title: 'Cent' },
    ]);
    history.dispose();
  });

  it('keeps a failure on the answer as an error code', async () => {
    const history = createHistory(memoryStorage());
    await history.loaded;
    const conversation = createConversation(shallowRef(ollama), history, () => 'en', noActions);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    );
    await conversation.send('Hello?');
    expect(history.current().turns.at(-1)).toMatchObject({ status: 'error', error: { code: 'ai-assistant.unreachable' } });
    history.dispose();
  });
});

describe('AI assistant tools', () => {
  it('reads tool calls from Ollama and sends the tools and the earlier results in its format', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        stream(lines({ message: { content: '', tool_calls: [{ function: { name: 'metronome-ui_setTempo', arguments: { bpm: 90 } } }] } })),
      ),
    );
    const calls = await chat(
      ollama,
      [
        { role: 'assistant', content: '', toolCalls: [{ id: 'a', name: 'project_get', arguments: {} }] },
        { role: 'tool', content: '{"bpm":120}', toolCall: { id: 'a', name: 'project_get' } },
      ],
      () => {},
      new AbortController().signal,
      { tools: [{ name: 'metronome-ui_setTempo', description: 'Sets the tempo', parameters: { type: 'object' } }] },
    );
    expect(calls).toEqual([{ id: expect.any(String), name: 'metronome-ui_setTempo', arguments: { bpm: 90 } }]);
    const body = JSON.parse((vi.mocked(fetch).mock.calls[0]![1] as RequestInit).body as string);
    expect(body.tools).toEqual([
      { type: 'function', function: { name: 'metronome-ui_setTempo', description: 'Sets the tempo', parameters: { type: 'object' } } },
    ]);
    expect(body.messages).toEqual([
      { role: 'assistant', content: '', tool_calls: [{ function: { name: 'project_get', arguments: {} } }] },
      { role: 'tool', content: '{"bpm":120}', tool_name: 'project_get' },
    ]);
  });

  it('puts OpenAI tool calls together from their pieces', async () => {
    const piece = (call: object) => `data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [call] } }] })}\n`;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        stream([
          piece({ index: 0, id: 'c1', function: { name: 'metronome-ui_setTempo', arguments: '' } }),
          piece({ index: 0, function: { arguments: '{"bpm":' } }),
          piece({ index: 0, function: { arguments: '75}' } }),
          'data: [DONE]\n',
        ]),
      ),
    );
    expect(await chat(lmStudio, [], () => {}, new AbortController().signal)).toEqual([
      { id: 'c1', name: 'metronome-ui_setTempo', arguments: { bpm: 75 } },
    ]);
  });

  it('runs a reading tool at once and answers on; a change waits for a yes, then runs as one step that can be undone', async () => {
    const history = createHistory(memoryStorage());
    await history.loaded;
    const { actions, ran, project } = fakeActions();
    const conversation = createConversation(shallowRef(ollama), history, () => 'en', actions);
    const answers = [
      lines({ message: { content: '', tool_calls: [{ function: { name: 'project_get', arguments: {} } }] } }),
      lines({ message: { content: '', tool_calls: [{ function: { name: 'metronome-ui_setTempo', arguments: { bpm: 90 } } }] } }),
      lines({ message: { content: 'The metronome runs at 90 BPM now.' } }),
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => stream(answers.shift()!)),
    );

    await conversation.send('Slow it down to 90');
    const turns = history.current().turns;
    // the project was read without asking; the tool list offers the commands for programs only
    expect(ran[0]).toEqual([{ command: 'project.get', arguments: {} }]);
    const firstBody = JSON.parse((vi.mocked(fetch).mock.calls[0]![1] as RequestInit).body as string);
    expect(firstBody.tools.map((tool: { function: { name: string } }) => tool.function.name)).toEqual([
      'project_get',
      'metronome-ui_setTempo',
    ]);
    const waiting = turns.at(-1)!;
    expect(waiting).toMatchObject({
      status: 'waiting',
      actions: [{ command: 'metronome-ui.setTempo', arguments: { bpm: 90 }, state: 'proposed' }],
    });
    expect(project.bpm).toBe(120);

    const written = waiting.endedAt;
    await conversation.confirm(waiting);
    expect(project.bpm).toBe(90);
    expect(waiting.endedAt).toBe(written);
    expect(waiting.actions![0]).toMatchObject({ state: 'done' });
    expect(turns.at(-1)).toMatchObject({ text: 'The metronome runs at 90 BPM now.', status: 'done' });
    // the model saw the result of its call
    const lastBody = JSON.parse((vi.mocked(fetch).mock.calls[2]![1] as RequestInit).body as string);
    expect(lastBody.messages.at(-1)).toMatchObject({ role: 'tool', tool_name: 'metronome-ui_setTempo' });

    expect(conversation.canUndo(waiting)).toBe(true);
    await conversation.undo(waiting);
    expect(project.bpm).toBe(120);
    expect(conversation.canUndo(waiting)).toBe(false);
    history.dispose();
  });

  it('declines waiting changes with a new question, and tells the model about unknown tools', async () => {
    const history = createHistory(memoryStorage());
    await history.loaded;
    const { actions, project } = fakeActions();
    const conversation = createConversation(shallowRef(ollama), history, () => 'en', actions);
    const answers = [
      lines({ message: { content: '', tool_calls: [{ function: { name: 'metronome-ui_setTempo', arguments: { bpm: 60 } } }] } }),
      lines({ message: { content: '', tool_calls: [{ function: { name: 'library_add', arguments: {} } }] } }),
      lines({ message: { content: 'I cannot add files.' } }),
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => stream(answers.shift()!)),
    );
    await conversation.send('Set 60');
    const waiting = history.current().turns.at(-1)!;
    await conversation.send('No, add a song instead');
    expect(waiting).toMatchObject({ status: 'done', actions: [{ state: 'declined' }] });
    expect(project.bpm).toBe(120);
    // library.add is not offered: the call fails at once and the model answers on
    const turns = history.current().turns;
    expect(turns.at(-2)!.actions![0]).toMatchObject({ state: 'failed', result: expect.stringContaining('no tool') });
    expect(turns.at(-1)).toMatchObject({ text: 'I cannot add files.' });
    history.dispose();
  });
});
