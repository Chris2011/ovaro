import type { Patch } from '@/commands/patches';
import { AppError } from '@/shared/errors';
import type { Account, Backend, ChangeResult, Role, WorkspaceListItem } from './backend';

/** The Ovaro server: the same origin as the app, or VITE_OVARO_SERVER (e.g. the desktop app). */
const BASE = (import.meta.env.VITE_OVARO_SERVER ?? '').replace(/\/+$/, '');

/** Calls the server's API; `X-Ovaro: 1` marks it as the app's own call (see server/main.ts). */
async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method: init.method ?? 'GET',
      credentials: 'include',
      headers: { 'X-Ovaro': '1', ...(init.body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new AppError('server.offline', 'The Ovaro server is not reachable');
  }
  if (res.status === 401) {
    throw new AppError('server.signedOut', 'Signed out');
  }
  if (!res.ok) {
    const detail = ((await res.json().catch(() => ({}))) as { error?: string }).error ?? `HTTP ${res.status}`;
    throw new AppError('server.failed', detail, { detail, status: res.status });
  }
  return (await res.json()) as T;
}

/** The sign-in methods the server offers (for the sign-in page). */
export const signInOptions = () =>
  fetch(`${BASE}/auth/providers`, { credentials: 'include' }).then(
    (r) => r.json() as Promise<{ providers: { id: string; name: string }[]; devLogin: boolean; devUser?: { name: string; email: string } }>,
  );

export const signInUrl = (provider: string, back: string) => `${BASE}/auth/login/${provider}?return=${encodeURIComponent(back)}`;

/** Development and tests: sign in with an e-mail address alone (only when the server allows it). */
export async function devSignIn(email: string, name: string): Promise<boolean> {
  const res = await fetch(`${BASE}/auth/dev-login`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, name }),
  });
  return res.ok;
}

/**
 * Connects to the server: the backend of the signed-in account, or undefined when nobody is signed in. Throws
 * `server.offline` when the server cannot be reached.
 */
export async function connectServer(): Promise<Backend | undefined> {
  let account: Account & { maxFileMb?: number };
  try {
    account = await call('/me');
  } catch (error) {
    if (error instanceof AppError && error.code === 'server.signedOut') {
      return undefined;
    }
    throw error;
  }
  const key = encodeURIComponent;
  return {
    account,
    settings: {
      all: () => call('/settings'),
      set: (k, value) => call(`/settings/${key(k)}`, { method: 'PUT', body: { value } }),
    },
    pluginData: {
      all: (pluginId) => call(`/plugin-data/${key(pluginId)}`),
      set: (pluginId, k, value) => call(`/plugin-data/${key(pluginId)}/${key(k)}`, { method: 'PUT', body: { value } }),
      delete: (pluginId, k) => call(`/plugin-data/${key(pluginId)}/${key(k)}`, { method: 'DELETE' }),
    },
    workspaces: {
      list: () => call<WorkspaceListItem[]>('/workspaces'),
      load: (id) => call<{ doc: unknown; rev: number; role: Role }>(`/workspaces/${key(id)}`),
      create: (doc) => call('/workspaces', { method: 'POST', body: { doc } }),
      remove: (id) => call(`/workspaces/${key(id)}`, { method: 'DELETE' }),
      change: async (id, patches: Patch[], connection) => {
        const body = JSON.stringify({ patches });
        const res = await fetch(`${BASE}/api/workspaces/${key(id)}/changes`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'X-Ovaro': '1', 'Content-Type': 'application/json', 'X-Ovaro-Connection': connection },
          body,
          // a small change still reaches the server when the page goes right after it (browsers allow up to 64 KB)
          keepalive: body.length < 60_000,
        });
        if (!res.ok) {
          throw new AppError(res.status === 401 ? 'server.signedOut' : 'server.failed', `HTTP ${res.status}`, { status: res.status });
        }
        return (await res.json()) as ChangeResult;
      },
      listen: (id, since, connection, listener) => {
        const stream = new EventSource(`${BASE}/api/workspaces/${key(id)}/events?since=${since}&connection=${key(connection)}`, {
          withCredentials: true,
        });
        stream.onmessage = (e) => listener.change(JSON.parse(String(e.data)) as { rev: number; patches: Patch[] });
        stream.addEventListener('reload', () => listener.reload());
        stream.onopen = () => listener.state('online');
        stream.onerror = () => listener.state('offline');
        return () => stream.close();
      },
    },
    files: {
      maxBytes: account.maxFileMb ? account.maxFileMb * 1024 * 1024 : undefined,
      // XMLHttpRequest: fetch does not tell how far an upload is
      upload: (workspaceId, file, onProgress) =>
        new Promise((resolve, reject) => {
          const failed = (status: number) =>
            reject(
              status === 401
                ? new AppError('server.signedOut', 'Signed out')
                : new AppError('files.failed', `HTTP ${status}`, { name: file.name, status }),
            );
          const xhr = new XMLHttpRequest();
          xhr.open('POST', `${BASE}/api/workspaces/${key(workspaceId)}/files`);
          xhr.withCredentials = true;
          xhr.setRequestHeader('X-Ovaro', '1');
          xhr.setRequestHeader('X-Ovaro-Name', key(file.name));
          xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
          xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
          xhr.onload = () => (xhr.status === 201 ? resolve((JSON.parse(xhr.responseText) as { url: string }).url) : failed(xhr.status));
          xhr.onerror = () => failed(0);
          xhr.send(file);
        }),
    },
    signOut: async () => {
      await fetch(`${BASE}/auth/logout`, { method: 'POST', credentials: 'include' });
    },
  };
}
