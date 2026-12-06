import type { DomainEvent, DomainEventType, Workspace } from '@/plugin-api';

/** The events a webhook can listen to on the page, most wanted first; `*` is all of them. */
export const EVENTS = [
  'task.created',
  'task.completed',
  'task.updated',
  'task.assigned',
  'task.deleted',
  'comment.added',
  'project.created',
  'status.posted',
  'form.submitted',
] as const satisfies readonly DomainEventType[];

/** One webhook of this device: where it calls, on which events, and the secret it signs with. */
export interface Webhook {
  id: string;
  url: string;
  /** Event types, or `['*']` for every event. */
  events: string[];
  /** Signs each call (HMAC-SHA256 of the body in `X-Ovaro-Signature`); empty for none. */
  secret: string;
  active: boolean;
}

/** One call and how it went: the HTTP status, or why it did not arrive. */
export interface Delivery {
  hookId: string;
  event: string;
  at: string;
  status?: number;
  error?: string;
}

/** Only https – and plain http to this computer, for trying a receiver out. */
export function validUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || (u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname));
  } catch {
    return false;
  }
}

export const listens = (hook: Webhook, type: string) => hook.active && (hook.events.includes('*') || hook.events.includes(type));

/** What a call carries: the event as it happened, the workspace, and the task or project it is about (as names, not only ids). */
export function payload(ws: Workspace, event: DomainEvent, at: string) {
  const taskId = 'taskId' in event ? event.taskId : undefined;
  const task = taskId ? ws.tasks[taskId] : undefined;
  const projectId = 'projectId' in event ? event.projectId : undefined;
  const project = projectId ? ws.projects[projectId] : undefined;
  return {
    event: event.type,
    at,
    workspace: { id: ws.id, name: ws.name },
    data: event,
    ...(task
      ? {
          task: {
            id: task.id,
            name: task.name,
            completed: task.completed,
            dueOn: task.dueOn ?? null,
            assignee: (task.assigneeId && ws.users[task.assigneeId]?.name) || null,
            projects: task.memberships.map((m) => ws.projects[m.projectId]?.name).filter(Boolean),
          },
        }
      : {}),
    ...(project ? { project: { id: project.id, name: project.name } } : {}),
  };
}

/**
 * "Add task" makes a task without a name and names it a moment later: its `task.created` waits for the name (at most
 * `waitMs`), so the receiver gets the task with its name. A task deleted before it got one is never announced.
 */
export function createNameWait(send: (event: DomainEvent) => void, nameOf: (taskId: string) => string | undefined, waitMs = 60_000) {
  const waiting = new Map<string, { event: DomainEvent; timer: ReturnType<typeof setTimeout> }>();
  const release = (taskId: string) => {
    const held = waiting.get(taskId);
    if (held) {
      clearTimeout(held.timer);
      waiting.delete(taskId);
      send(held.event);
    }
  };
  return {
    handle(event: DomainEvent) {
      if (event.type === 'task.created' && !nameOf(event.taskId)?.trim()) {
        waiting.set(event.taskId, { event, timer: setTimeout(() => release(event.taskId), waitMs) });
        return;
      }
      if (event.type === 'task.deleted' && waiting.has(event.taskId)) {
        clearTimeout(waiting.get(event.taskId)!.timer);
        waiting.delete(event.taskId);
        return;
      }
      if (event.type === 'task.updated' && event.changes.includes('name')) {
        release(event.taskId);
      }
      send(event);
    },
    stop() {
      waiting.forEach((held) => clearTimeout(held.timer));
      waiting.clear();
    },
  };
}

const hex = (buffer: ArrayBuffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** HMAC-SHA256 of the body with the secret, as the receiver checks it: `sha256=<hex>`. */
export async function sign(secret: string, body: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return `sha256=${hex(await crypto.subtle.sign('HMAC', key, enc.encode(body)))}`;
}

/** Sends one call. A receiver that does not allow web pages (CORS) or is offline gives an error, not a status. */
export async function deliver(fetcher: typeof fetch, hook: Webhook, event: string, body: string, at: string): Promise<Delivery> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'X-Ovaro-Event': event };
  if (hook.secret) {
    headers['X-Ovaro-Signature'] = await sign(hook.secret, body);
  }
  try {
    const response = await fetcher(hook.url, { method: 'POST', headers, body, signal: AbortSignal.timeout(15_000) });
    return { hookId: hook.id, event, at, status: response.status };
  } catch (error) {
    return { hookId: hook.id, event, at, error: error instanceof Error ? error.message : String(error) };
  }
}
