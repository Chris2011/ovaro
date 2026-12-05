import { shallowRef, type ShallowRef } from 'vue';
import { AppError, type CommandInfo, type HelpDoc, type Result } from '@/plugin-api';
import { chat, splitThinking, type ChatMessage, type ToolCall, type ToolSpec } from './chat';
import { newId, type Action, type ChatHistory, type ChatTurn, type Source } from './history';
import type { AiConfig } from './providers';

/** How many earlier messages the model sees – more cost time and memory, fewer make it forget. */
const CONTEXT_TURNS = 12;
/** Rounds of tool use for one question; then the model has to answer in words. */
const MAX_TOOL_ROUNDS = 4;
/** A tool result longer than this is cut – a whole project would fill the model's memory. */
const MAX_RESULT = 4000;
/** Help texts given to the model with a question – its sources. */
const SOURCES = 4;

/** What the assistant may do in Ovaro: its commands (as tools), run as one undo step, and undo that step. */
export interface Actions {
  /** The commands the model may use. */
  list(): CommandInfo[];
  /** Runs the commands in order, all in one undo step; one result each. */
  run(calls: { command: string; arguments: Record<string, unknown> }[]): Promise<Result<unknown>[]>;
  /** A fingerprint of the open project, to tell whether an undo would still undo the assistant's step. */
  fingerprint(): string;
  undo(): Promise<void>;
  /** Ovaro's help (FAQ, glossary, guides, commands) that may answer a question, best first. */
  help(question: string, limit: number): HelpDoc[];
}

/** What the model is told about itself; the language is the app's, so it answers in it. Not shown in the UI. */
function systemPrompt(language: string): string {
  return [
    'You are the work assistant inside Ovaro, a work-management app: tasks, subtasks, projects with sections,',
    'My tasks, due dates, assignees, custom fields, goals, portfolios, rules and pages.',
    'Help plan and organise work: break goals into tasks, write task descriptions and status updates, summarise',
    'a project or a comment thread, find what is overdue or blocked, and suggest next steps. Keep answers short.',
    'Read the workspace first (workspace_get, project_get, task_get) instead of guessing ids; dates are YYYY-MM-DD.',
    "Ovaro's commands are your tools: use one only when the user asks you to change or look up something in Ovaro.",
    'The user confirms every change before it runs. Afterwards say in one sentence what you did.',
    "With a question come excerpts from Ovaro's own help: for questions about Ovaro, answer from them and say",
    'nothing about features they do not mention; if they do not answer it, say so.',
    `Answer in ${language}.`,
  ].join(' ');
}
/** The help texts for a question, as the model reads them. */
const helpMessage = (docs: readonly HelpDoc[]): ChatMessage => ({
  role: 'system',
  content: ["Ovaro's help on this question:", ...docs.map((d, i) => `[${i + 1}] ${d.title}: ${d.text}`)].join('\n'),
});
/** "de" → "German": the language's English name, which every model understands. */
const languageName = (locale: string) => new Intl.DisplayNames(['en'], { type: 'language' }).of(locale) ?? 'English';
/** Clients accept only [A-Za-z0-9_-] in tool names: "metronome-ui.setTempo" → "metronome-ui_setTempo". */
export const toolName = (command: string) => command.replaceAll('.', '_');
/** A file in a result (a song, a picture) is no text for the model: only its name, type and size go in. */
function withoutFile(value: unknown): unknown {
  const file = value as { name?: string; type?: string; base64?: string } | null;
  return typeof file?.base64 === 'string' ? { name: file.name, type: file.type, bytes: Math.floor((file.base64.length * 3) / 4) } : value;
}
const toError = (error: unknown) =>
  error instanceof AppError ? error : new AppError('ai-assistant.failed', String(error), { detail: String(error) });

/**
 * A conversation with the configured model: sends a question with the recent messages and streams the answer into the
 * current chat (thoughts apart). The model may use Ovaro's commands as tools: commands that only read run at once,
 * the others wait for the user's yes ("waiting") and then run as one undo step; their results go back to the model,
 * which answers on. One answer at a time.
 */
export function createConversation(config: ShallowRef<AiConfig>, history: ChatHistory, locale: () => string, actions: Actions) {
  const busy = shallowRef(false);
  let abort: AbortController | undefined;

  function push(turn: Omit<ChatTurn, 'id' | 'createdAt'>): ChatTurn {
    const session = history.current();
    session.turns.push({ id: newId(), createdAt: Date.now(), ...turn });
    history.touch(session, config.value.model);
    // the reactive copy in the history, so changes to it are seen and saved
    return session.turns.at(-1)!;
  }
  function finish(turn: ChatTurn, status: NonNullable<ChatTurn['status']>, error?: AppError): void {
    turn.status = status;
    // an answer that waited for a yes keeps the time it took to write, not the time the user took
    turn.endedAt ??= Date.now();
    if (error) {
      turn.error = { code: error.code, params: error.params };
    }
    history.touch(history.current(), config.value.model);
  }

  /** The recent messages as the model sees them: answers with the tools they used and each tool's result. */
  function context(): ChatMessage[] {
    const usable = (turn: ChatTurn) =>
      turn.role === 'user' || turn.status === 'done' || (turn.status === 'stopped' && (turn.text || turn.actions?.length));
    return history
      .current()
      .turns.filter(usable)
      .slice(-CONTEXT_TURNS)
      .flatMap((turn): ChatMessage[] => {
        const settled = (turn.actions ?? []).filter((a) => a.state !== 'proposed');
        return [
          {
            role: turn.role,
            content: turn.text,
            toolCalls: settled.map((a) => ({ id: a.id, name: toolName(a.command), arguments: a.arguments })),
          },
          ...settled.map((a): ChatMessage => ({
            role: 'tool',
            content: a.result ?? '',
            toolCall: { id: a.id, name: toolName(a.command) },
          })),
        ];
      });
  }
  /** The commands the model may use, as tools. */
  function tools(): { specs: ToolSpec[]; commands: Map<string, CommandInfo> } {
    const offered = actions.list().filter((c) => c.remote && c.enabled && !c.id.startsWith('ai-assistant.'));
    return {
      specs: offered.map((c) => ({
        name: toolName(c.id),
        description: c.description ?? c.id,
        parameters: c.params ?? { type: 'object', properties: {} },
      })),
      commands: new Map(offered.map((c) => [toolName(c.id), c])),
    };
  }

  /** Runs the proposed actions of an answer as one undo step and keeps each outcome. */
  async function runActions(turn: ChatTurn): Promise<void> {
    const pending = (turn.actions ?? []).filter((a) => a.state === 'proposed');
    const before = actions.fingerprint();
    const results = await actions.run(pending.map((a) => ({ command: a.command, arguments: a.arguments })));
    pending.forEach((action, index) => {
      const result = results[index]!;
      if (result.ok) {
        action.state = 'done';
        action.result = (JSON.stringify(withoutFile(result.value ?? { ok: true })) ?? '').slice(0, MAX_RESULT);
      } else {
        action.state = 'failed';
        action.error = { code: result.error.code, params: result.error.params };
        action.result = `Failed – ${result.error.code}: ${result.error.message}`;
      }
    });
    const after = actions.fingerprint();
    if (after !== before) {
      turn.changed = after;
    }
  }

  /** Streams one answer; asks for tools (up to MAX_TOOL_ROUNDS times), runs those that only read and answers on. */
  async function respond(round: number, docs: readonly HelpDoc[] = []): Promise<void> {
    const { specs, commands } = tools();
    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt(languageName(locale())) },
      ...(docs.length ? [helpMessage(docs)] : []),
      ...context(),
    ];
    const sources = docs.map(({ kind, id, title }): Source => ({ kind, id, title }));
    const answer = push({
      role: 'assistant',
      text: '',
      status: 'streaming',
      model: config.value.model,
      ...(sources.length ? { sources } : {}),
    });
    abort = new AbortController();
    let raw = '';
    let thoughts = '';
    let calls: ToolCall[];
    try {
      calls = await chat(
        { ...config.value },
        messages,
        (delta) => {
          raw += delta.text ?? '';
          thoughts += delta.thinking ?? '';
          const parts = splitThinking(raw);
          answer.text = parts.text;
          answer.thinking = (thoughts + parts.thinking).trim() || undefined;
        },
        abort.signal,
        { tools: round < MAX_TOOL_ROUNDS ? specs : undefined },
      );
    } catch (error) {
      finish(answer, abort.signal.aborted ? 'stopped' : 'error', abort.signal.aborted ? undefined : toError(error));
      return;
    }
    if (!calls.length) {
      finish(answer, 'done');
      return;
    }
    answer.actions = calls.map((call): Action => {
      const command = commands.get(call.name);
      return command
        ? { id: call.id, command: command.id, arguments: call.arguments, state: 'proposed' }
        : {
            id: call.id,
            command: call.name,
            arguments: call.arguments,
            state: 'failed',
            result: `Failed – there is no tool "${call.name}".`,
          };
    });
    if (answer.actions.every((a) => a.state !== 'proposed' || commands.get(toolName(a.command))?.readOnly)) {
      await runActions(answer);
      finish(answer, 'done');
      await respond(round + 1);
      return;
    }
    finish(answer, 'waiting');
  }

  /** Runs `work` as the one answer being written. */
  async function working(work: () => Promise<void>): Promise<void> {
    busy.value = true;
    try {
      await work();
    } finally {
      busy.value = false;
      abort = undefined;
    }
  }
  /** Answers that still wait for a yes: a new question declines them. */
  function declineWaiting(): void {
    for (const turn of history.current().turns.filter((t) => t.status === 'waiting')) {
      turn.actions
        ?.filter((a) => a.state === 'proposed')
        .forEach((a) => Object.assign(a, { state: 'declined', result: 'Declined by the user.' }));
      finish(turn, 'done');
    }
  }

  return {
    busy,
    async send(question: string): Promise<void> {
      const text = question.trim();
      if (busy.value || !text || !config.value.configured) {
        return;
      }
      declineWaiting();
      push({ role: 'user', text });
      await working(() => respond(0, actions.help(text, SOURCES)));
    },
    /** The user's yes: runs the proposed commands (one undo step), then the model answers on. */
    async confirm(turn: ChatTurn): Promise<void> {
      if (busy.value || turn.status !== 'waiting') {
        return;
      }
      await working(async () => {
        await runActions(turn);
        finish(turn, 'done');
        await respond(1);
      });
    },
    /** The user's no: nothing runs, the model hears so with the next question. */
    decline: declineWaiting,
    /** Undoes the step of an answer – while the project is still as that step left it. */
    canUndo: (turn: ChatTurn) => !!turn.changed && !turn.undone && turn.changed === actions.fingerprint(),
    async undo(turn: ChatTurn): Promise<void> {
      if (turn.changed && !turn.undone && turn.changed === actions.fingerprint()) {
        await actions.undo();
        turn.undone = true;
        history.touch(history.current(), config.value.model);
      }
    },
    /** The title (i18n key) of a command, for the list of what the assistant wants to do. */
    commandTitle: (id: string) => actions.list().find((c) => c.id === id)?.title ?? id,
    /** Stops the answer being written; what came so far stays. */
    stop: () => abort?.abort(),
    /** Starts a new chat (not while an answer is written). */
    newChat(): void {
      if (!busy.value) {
        declineWaiting();
        history.newSession(config.value.model);
      }
    },
  };
}
export type Conversation = ReturnType<typeof createConversation>;
