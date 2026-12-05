import type { Patch } from '@/plugin-api';

/** What a device keeps about the server workspace its local workspace is joined to. */
export interface Link {
  url: string;
  workspaceId: string;
  /** This person's token (secret: stays in this browser). */
  token: string;
  /** The last server revision this device has. */
  rev: number;
  /** Own changes not yet accepted by the server (offline), oldest first. */
  pending: Patch[][];
}

/** An invite code: server, workspace and a person's token in one string to copy. */
export const inviteCode = (url: string, workspaceId: string, token: string): string =>
  btoa(JSON.stringify({ u: url, w: workspaceId, t: token })).replace(/=+$/, '');

export function readInvite(code: string): { url: string; workspaceId: string; token: string } | undefined {
  try {
    const v = JSON.parse(atob(code.trim())) as { u?: string; w?: string; t?: string };
    return v.u && v.w && v.t ? { url: v.u.replace(/\/+$/, ''), workspaceId: v.w, token: v.t } : undefined;
  } catch {
    return undefined;
  }
}

/** Changes worth sending: never who "I" am (that differs per device). */
export const shareable = (patches: Patch[]): Patch[] => patches.filter((p) => p.path.length && p.path[0] !== 'meId' && p.path[0] !== 'id');

/**
 * Talks to the sync server for one linked workspace: sends own changes in order (keeping them while offline), takes
 * changes of others from the live stream, and reports what the server refused (its value then wins here).
 */
export function createConnection(
  link: Link,
  deps: {
    applyRemote(patches: Patch[]): void;
    save(link: Link): Promise<void>;
    onRefused(count: number): void;
    onState(state: 'online' | 'offline'): void;
    fetch?: typeof fetch;
    EventSource?: typeof EventSource;
  },
) {
  const http = deps.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const connection = crypto.randomUUID();
  const base = `${link.url}/workspaces/${link.workspaceId}`;
  let sending = false;
  let stream: EventSource | undefined;

  const take = (rev: number, patches: Patch[]) => {
    if (rev > link.rev) {
      deps.applyRemote(patches);
      link.rev = rev;
      void deps.save(link);
    }
  };

  /** Sends the waiting changes one step after the other; stops at the first network error (tried again later). */
  async function flush(): Promise<void> {
    if (sending) {
      return;
    }
    sending = true;
    try {
      while (link.pending.length) {
        const res = await http(`${base}/changes`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${link.token}`, 'Content-Type': 'application/json', 'X-Ovaro-Connection': connection },
          body: JSON.stringify({ patches: link.pending[0] }),
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const result = (await res.json()) as { rev: number; refused: { path: string[]; value: unknown }[] };
        link.pending.shift();
        if (result.refused.length) {
          deps.applyRemote(result.refused.map((r) => ({ path: r.path, before: undefined, after: r.value })));
          deps.onRefused(result.refused.length);
        }
        // the own change is the newest the server has only when nobody else changed in between
        if (result.rev === link.rev + 1) {
          link.rev = result.rev;
        }
        await deps.save(link);
      }
      deps.onState('online');
    } catch {
      deps.onState('offline');
    } finally {
      sending = false;
    }
  }

  return {
    /** Queues own changes and sends them. */
    send(patches: Patch[]) {
      const own = shareable(patches);
      if (own.length) {
        link.pending.push(own);
        void deps.save(link).then(flush);
      }
    },
    flush,
    /** Opens the live stream (missed changes first); a stream that is too old loads the whole document. */
    start(reload: () => Promise<void>) {
      const Source = deps.EventSource ?? EventSource;
      stream = new Source(`${base}/events?token=${encodeURIComponent(link.token)}&since=${link.rev}&connection=${connection}`);
      stream.onmessage = (e) => {
        const change = JSON.parse(String(e.data)) as { rev: number; patches: Patch[] };
        take(change.rev, change.patches);
      };
      stream.addEventListener('reload', () => void reload());
      stream.onopen = () => {
        deps.onState('online');
        void flush();
      };
      stream.onerror = () => deps.onState('offline');
    },
    stop() {
      stream?.close();
      stream = undefined;
    },
  };
}
