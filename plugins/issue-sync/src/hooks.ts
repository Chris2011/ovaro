import type { Id } from '@/plugin-api';
import type { Hook, Links } from './engine';

/** The address the service's webhook calls (ADR-008): the Ovaro server. */
export const hookUrl = (h: Hook) => `${h.url}/hooks/${h.key}`;

/** A long random key: the webhook's only secret. */
export const newHookKey = () => `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll('-', '');

/**
 * Listens to the webhooks of the live projects that have one. A signal syncs its project a moment later, so signals
 * close together (a bulk edit there, our own changes coming back) make one sync.
 */
export function createHookListener(onSignal: (projectId: Id) => void, Source?: typeof EventSource, delayMs = 2000) {
  const open = new Map<Id, { key: string; source: EventSource; timer?: ReturnType<typeof setTimeout> }>();
  const close = (id: Id) => {
    const entry = open.get(id);
    entry?.source.close();
    clearTimeout(entry?.timer);
    open.delete(id);
  };
  return {
    /** Opens what is new, closes what is gone, off or has another key. */
    update(links: Links) {
      const wanted = new Map(
        Object.entries(links.projects)
          .filter(([, l]) => l.live && l.hook)
          .map(([id, l]) => [id, l.hook!]),
      );
      [...open.keys()].filter((id) => wanted.get(id)?.key !== open.get(id)!.key).forEach(close);
      for (const [id, hook] of wanted) {
        if (!open.has(id)) {
          const source = new (Source ?? EventSource)(`${hook.url}/api/hooks/${hook.key}/events`, { withCredentials: true });
          const entry: { key: string; source: EventSource; timer?: ReturnType<typeof setTimeout> } = { key: hook.key, source };
          source.onmessage = () => {
            clearTimeout(entry.timer);
            entry.timer = setTimeout(() => onSignal(id), delayMs);
          };
          open.set(id, entry);
        }
      }
    },
    stop() {
      [...open.keys()].forEach(close);
    },
  };
}
