import { shallowReactive, shallowRef } from 'vue';

/** One request this tab ran for a program: when, who, which command, how it ended, how long it took. */
export interface Activity {
  at: number;
  caller: string;
  command: string;
  ok: boolean;
  code?: string;
  ms: number;
}

/** The last requests are kept; older ones go. */
export const ACTIVITY_LIMIT = 100;

/**
 * What the remote control panel shows: whether this tab receives the requests, and the requests it ran, newest first.
 * Kept in memory only – a reload starts a fresh log.
 */
export function createActivity() {
  const entries = shallowReactive<Activity[]>([]);
  const receiving = shallowRef(false);
  return {
    entries,
    receiving,
    record(entry: Activity): void {
      entries.unshift(entry);
      entries.splice(ACTIVITY_LIMIT);
    },
  };
}

export type ActivityLog = ReturnType<typeof createActivity>;
