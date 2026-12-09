import { useTimeoutFn } from '@vueuse/core';
import { reactive } from 'vue';
import { Emitter } from '@/shared/events';

export type ToastKind = 'info' | 'success' | 'error';

export interface Toast {
  id: number;
  kind: ToastKind;
  /** i18n key or plain text. */
  text: string;
  params?: Record<string, unknown>;
  /** A button in the toast, e.g. "Restore" for a task just completed; a click runs it and closes the toast. */
  action?: { label: string; run: () => unknown };
  /** A second, optional step next to the action, e.g. "Also complete 3 subtasks"; a click runs it and only it goes. */
  extra?: { label: string; params?: Record<string, unknown>; run: () => unknown };
  /** When the toast closes by itself (ms since epoch); a toast with an action counts down to it. */
  endsAt: number;
}

export const toasts = reactive<Toast[]>([]);
/** Every toast as it is shown, e.g. for a guide that explains errors on request. */
export const toastShown = new Emitter<Toast>();
let toastId = 0;

/** At most this many toasts at once; a new one pushes out the oldest, one without a button first. */
export const MAX_TOASTS = 3;

export function toast(t: Omit<Toast, 'id' | 'endsAt'> & { timeoutMs?: number }): void {
  const timeout = t.timeoutMs ?? (t.kind === 'error' ? 7000 : 3500);
  const entry: Toast = {
    id: ++toastId,
    kind: t.kind,
    text: t.text,
    params: t.params,
    action: t.action,
    extra: t.extra,
    endsAt: Date.now() + timeout,
  };
  toasts.push(entry);
  toastShown.emit(entry);
  if (toasts.length > MAX_TOASTS) {
    toasts.splice(
      Math.max(
        0,
        toasts.slice(0, -1).findIndex((x) => !x.action),
      ),
      1,
    );
  }
  useTimeoutFn(() => dismissToast(entry.id), timeout);
}

/** Runs the extra step of a toast; the toast stays (its action still works), only the extra button goes. */
export function runToastExtra(id: number): void {
  const entry = toasts.find((t) => t.id === id);
  const extra = entry?.extra;
  if (entry && extra) {
    entry.extra = undefined;
    void extra.run();
  }
}

export function dismissToast(id: number): void {
  const i = toasts.findIndex((t) => t.id === id);
  if (i >= 0) {
    toasts.splice(i, 1);
  }
}
