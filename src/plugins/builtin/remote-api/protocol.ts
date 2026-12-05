/**
 * The messages between the bridge (dev server) and the open Ovaro tab, over the dev server's WebSocket. Shared by
 * both sides; no imports, so the server can load it too.
 */
export const EVENTS = {
  /** tab → bridge: "send requests to me" – on load, focus and when the tab becomes visible. */
  hello: 'ovaro:remote:hello',
  /** bridge → tab: run a command (or list them). */
  request: 'ovaro:remote:request',
  /** tab → bridge: the result. */
  response: 'ovaro:remote:response',
  /** bridge → tab: whether this tab receives the requests now. */
  active: 'ovaro:remote:active',
} as const;

/** A request for the list of commands instead of running one. */
export const LIST = '__list';

export interface BridgeRequest {
  id: string;
  command: string;
  params?: unknown;
  /** Who asked (the program's User-Agent), for the activity log. */
  caller?: string;
}

export type BridgeResponse =
  | { id: string; ok: true; value: unknown }
  | { id: string; ok: false; error: { code: string; message: string; params?: Record<string, unknown> } };

/** A command as the API lists it (the plugin API's `CommandInfo`, repeated here: the server cannot import the app). */
export interface CommandInfo {
  id: string;
  title: string;
  category?: string;
  description?: string;
  params?: Record<string, unknown>;
  remote: boolean;
  readOnly: boolean;
  enabled: boolean;
}
