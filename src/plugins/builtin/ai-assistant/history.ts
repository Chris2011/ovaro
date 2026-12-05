import { watchDebounced } from '@vueuse/core';
import { effectScope, reactive } from 'vue';
import type { PluginStorage } from '@/plugin-api';

/** One message of a chat. An assistant answer keeps its model, its thoughts, how long it took and how it ended. */
export interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  thinking?: string;
  createdAt: number;
  endedAt?: number;
  model?: string;
  /** `waiting`: it asks to run commands and waits for the user's yes or no. */
  status?: 'streaming' | 'waiting' | 'done' | 'error' | 'stopped';
  /** Why it failed: an AppError's code and parameters (kept as plain data). */
  error?: { code: string; params: Record<string, unknown> };
  /** The commands it asked to run, and how each went. */
  actions?: Action[];
  /** After its commands changed the project: a fingerprint of the project then – undo is offered while it matches. */
  changed?: string;
  undone?: boolean;
  /** The help texts the model was given with the question (shown as its sources). */
  sources?: Source[];
}

/** A help text an answer is based on: FAQ entry, glossary term, guide, tour or command. */
export interface Source {
  kind: 'faq' | 'guide' | 'glossary' | 'tour' | 'command';
  id: string;
  /** Translated when asked. */
  title: string;
}

/** A command the assistant asked to run (a tool call): proposed, then done, failed or declined. */
export interface Action {
  /** The tool call's id – links the result to it. */
  id: string;
  command: string;
  arguments: Record<string, unknown>;
  state: 'proposed' | 'done' | 'failed' | 'declined';
  /** What the model is told about the outcome (JSON of the result, or the error). */
  result?: string;
  error?: { code: string; params: Record<string, unknown> };
}

/** One conversation. `title` is the start of its first question; empty until there is one. */
export interface ChatSession {
  id: string;
  title: string;
  created: number;
  updated: number;
  model: string;
  turns: ChatTurn[];
}

interface HistoryState {
  sessions: ChatSession[];
  currentId: string;
}

const KEY = 'history';
/** Older chats go beyond this. */
export const MAX_SESSIONS = 80;
const TITLE_LENGTH = 70;
export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/**
 * The chats with the assistant, kept in the plugin's storage: saved at once when a message is added or ends and when
 * chats are opened or deleted; while an answer streams (many changes a second), a moment after the last change.
 * Nothing is saved before the stored chats are in, so they are never overwritten. Interrupted answers of an earlier
 * visit count as stopped.
 */
export function createHistory(storage: PluginStorage) {
  const state = reactive<HistoryState>({ sessions: [], currentId: '' });
  const scope = effectScope(true);
  let ready = false;
  function save(): void {
    if (ready) {
      state.sessions.sort((a, b) => b.updated - a.updated);
      state.sessions.splice(MAX_SESSIONS);
      void storage.set(KEY, JSON.parse(JSON.stringify(state)) as HistoryState);
    }
  }
  const loaded = storage.get<HistoryState>(KEY, { sessions: [], currentId: '' }).then((stored) => {
    for (const turn of stored.sessions.flatMap((session) => session.turns)) {
      if (turn.status === 'streaming') {
        turn.status = 'stopped';
      }
    }
    // a chat started before the stored ones came in stays on top
    state.sessions.push(...stored.sessions.filter((s) => !state.sessions.some((own) => own.id === s.id)));
    state.currentId ||= stored.currentId;
    ready = true;
    scope.run(() => watchDebounced(state, save, { deep: true, debounce: 400 }));
  });

  /** A new chat – or the current one, while it is still empty. */
  function newSession(model = ''): ChatSession {
    const current = state.sessions.find((s) => s.id === state.currentId);
    if (current && !current.turns.length) {
      current.model = model || current.model;
      return current;
    }
    state.sessions.unshift({ id: newId(), title: '', created: Date.now(), updated: Date.now(), model, turns: [] });
    state.currentId = state.sessions[0]!.id;
    return state.sessions[0]!;
  }
  const current = (): ChatSession => state.sessions.find((s) => s.id === state.currentId) ?? newSession();

  return {
    state,
    loaded,
    /** Stops saving (the plugin is switched off). */
    dispose: () => scope.stop(),
    newSession,
    current,
    open(id: string): void {
      if (state.sessions.some((s) => s.id === id)) {
        state.currentId = id;
        save();
      }
    },
    remove(id: string): void {
      const index = state.sessions.findIndex((s) => s.id === id);
      if (index >= 0) {
        state.sessions.splice(index, 1);
        if (state.currentId === id) {
          state.currentId = state.sessions[0]?.id ?? '';
        }
        save();
      }
    },
    clear(): void {
      state.sessions.splice(0);
      state.currentId = '';
      save();
    },
    /** When a message is added or ends: time, model, the title from the first question – and saved. */
    touch(session: ChatSession, model: string): void {
      session.updated = Date.now();
      session.model = model;
      session.title ||= session.turns.find((turn) => turn.role === 'user')?.text.slice(0, TITLE_LENGTH) ?? '';
      save();
    },
  };
}
export type ChatHistory = ReturnType<typeof createHistory>;

/** The chats that mention `search` (title or a message), newest first, grouped by the day of their last message. */
export function groupByDay(sessions: readonly ChatSession[], search: string, dayOf: (time: number) => string) {
  const term = search.trim().toLowerCase();
  const matches = (s: ChatSession) =>
    !term || s.title.toLowerCase().includes(term) || s.turns.some((turn) => turn.text.toLowerCase().includes(term));
  const groups: { day: string; sessions: ChatSession[] }[] = [];
  for (const session of sessions.filter((s) => s.turns.length && matches(s)).sort((a, b) => b.updated - a.updated)) {
    const day = dayOf(session.updated);
    const last = groups.at(-1);
    if (last?.day === day) {
      last.sessions.push(session);
    } else {
      groups.push({ day, sessions: [session] });
    }
  }
  return groups;
}
