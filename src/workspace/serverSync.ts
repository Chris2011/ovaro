import { shallowRef } from 'vue';
import type { Backend } from '@/backend/backend';
import type { Patch } from '@/commands/patches';

/** Whether the open workspace is in step with the server; `saving` while own changes are on the way. */
export const syncState = shallowRef<'online' | 'saving' | 'offline'>('online');

/** Changes worth sending: never who "I" am (that differs per person). */
export const shareable = (patches: Patch[]): Patch[] => patches.filter((p) => p.path.length && p.path[0] !== 'meId' && p.path[0] !== 'id');

/**
 * Keeps one open workspace in step with the server (ADR-010): sends own changes in order (holding them while the
 * server cannot be reached), takes changes of others from the live stream, and writes in what the server decided –
 * its value where it refused a change, and what it added (task numbers).
 */
export function createServerSync(
  backend: Backend,
  workspaceId: string,
  startRev: number,
  deps: {
    applyRemote(patches: Patch[]): void;
    /** Away too long: the whole document again. */
    reload(): Promise<void>;
    onRefused(count: number): void;
  },
) {
  const connection = crypto.randomUUID();
  let rev = startRev;
  const pending: Patch[][] = [];
  let sending = false;
  let stop: (() => void) | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;

  const write = (list: { path: string[]; value: unknown }[]) => {
    if (list.length) {
      deps.applyRemote(list.map((r) => ({ path: r.path, before: undefined, after: r.value })));
    }
  };

  /** Sends the waiting changes one after the other; at a network error it tries again a little later. */
  async function flush(): Promise<void> {
    if (sending) {
      return;
    }
    sending = true;
    clearTimeout(retry);
    try {
      while (pending.length) {
        syncState.value = 'saving';
        const result = await backend.workspaces.change(workspaceId, pending[0]!, connection);
        pending.shift();
        write(result.refused);
        write(result.amended);
        if (result.refused.length) {
          deps.onRefused(result.refused.length);
        }
        // the own change is the newest the server has only when nobody else changed in between
        if (result.rev === rev + 1) {
          rev = result.rev;
        }
      }
      syncState.value = 'online';
    } catch {
      syncState.value = 'offline';
      retry = setTimeout(() => void flush(), 5000);
    } finally {
      sending = false;
    }
  }

  return {
    /** Queues own changes and sends them. */
    send(patches: Patch[]) {
      const own = shareable(patches);
      if (own.length) {
        pending.push(own);
        void flush();
      }
    },
    flush,
    /** Own changes the server does not have yet. */
    get pending() {
      return pending.length > 0 || sending;
    },
    start() {
      stop = backend.workspaces.listen(workspaceId, rev, connection, {
        change: (c) => {
          if (c.rev > rev) {
            deps.applyRemote(c.patches);
            rev = c.rev;
          }
        },
        reload: () => void deps.reload(),
        state: (state) => {
          if (state === 'online') {
            void flush();
          }
          if (!sending) {
            syncState.value = state;
          }
        },
      });
    },
    /** Uses the revision of a freshly loaded document. */
    reset(nextRev: number) {
      rev = nextRev;
    },
    stop() {
      stop?.();
      clearTimeout(retry);
    },
  };
}
