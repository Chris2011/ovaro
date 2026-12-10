import type { Patch } from '@/commands/patches';
import type { Workspace } from '@/workspace/types';

/**
 * Where Ovaro keeps its data (ADR-010): the Ovaro server with its database – nothing stays in the browser. The demo
 * on the web and the unit tests use the same interface in memory (`memoryBackend`).
 */
export interface Account {
  id: string;
  email: string;
  name: string;
}

export interface WorkspaceListItem {
  id: string;
  name: string;
  updatedAt: string;
}

export type Role = 'admin' | 'member' | 'guest';

/** What the server did with a change: its revision, what it refused (its value wins) and what it added (numbers). */
export interface ChangeResult {
  rev: number;
  refused: { path: string[]; value: unknown }[];
  amended: { path: string[]; value: unknown }[];
}

export interface Listener {
  /** Changes of others, in order. */
  change(change: { rev: number; patches: Patch[] }): void;
  /** Away too long for the server's log: load the whole document. */
  reload(): void;
  state(state: 'online' | 'offline'): void;
}

export interface Backend {
  account: Account;
  settings: {
    all(): Promise<Record<string, unknown>>;
    set(key: string, value: unknown): Promise<void>;
  };
  /** Each plugin's own values, per account (`ctx.storage`). */
  pluginData: {
    all(pluginId: string): Promise<Record<string, unknown>>;
    set(pluginId: string, key: string, value: unknown): Promise<void>;
    delete(pluginId: string, key: string): Promise<void>;
  };
  workspaces: {
    list(): Promise<WorkspaceListItem[]>;
    load(id: string): Promise<{ doc: unknown; rev: number; role: Role }>;
    /** Stores a new workspace; this account becomes its admin. */
    create(doc: Workspace): Promise<{ id: string; rev: number }>;
    remove(id: string): Promise<void>;
    change(id: string, patches: Patch[], connection: string): Promise<ChangeResult>;
    /** Live changes of others since `since`; returns a function that stops listening. */
    listen(id: string, since: number, connection: string, listener: Listener): () => void;
  };
  /** Attached files: stored apart from the workspace, which holds only their address (ADR-011). */
  files: {
    /** The largest file it takes, in bytes. */
    maxBytes?: number;
    /** Stores a file; returns its address. `onProgress` gets the share sent, from 0 to 1. */
    upload(workspaceId: string, file: File, onProgress?: (share: number) => void): Promise<string>;
  };
  signOut(): Promise<void>;
}
