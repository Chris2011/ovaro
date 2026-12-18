import { AppError } from '@/plugin-api';
import type { Fetch, Repo } from './types';

/** Pages fetched at most per list (100 items each): enough for a team, bounded for a huge account. */
export const MAX_PAGES = 10;

type Json = Record<string, unknown>;
export type Call = <T = Json>(path: string, init?: { method?: string; body?: unknown }) => Promise<{ data: T; link: string }>;

/** Longest wait a service may ask for when it gets too many calls (Trello: 100 in 10 s). */
const MAX_WAIT_S = 30;

/** What a service says is wrong with the values sent (Redmine: `{ "errors": ["…"] }`), for the message. */
async function reasons(res: Response): Promise<string> {
  const data = (await res.json().catch(() => undefined)) as { errors?: unknown } | undefined;
  return Array.isArray(data?.errors) ? `: ${data.errors.filter((e) => typeof e === 'string').join(', ')}` : '';
}

/**
 * One authorised JSON call; offline, a bad token and other HTTP errors become AppErrors with a code. Too many calls
 * (429) wait as long as the service asks and go out again.
 */
export function caller(base: string, auth: string, fetcher: Fetch, extra: Record<string, string> = {}): Call {
  return async <T>(path: string, init: { method?: string; body?: unknown } = {}) => {
    const send = async (): Promise<Response> => {
      try {
        return await fetcher(path.startsWith('http') ? path : base + path, {
          method: init.method ?? (init.body ? 'POST' : 'GET'),
          headers: { Authorization: auth, Accept: 'application/json', 'Content-Type': 'application/json', ...extra },
          body: init.body ? JSON.stringify(init.body) : undefined,
        });
      } catch (error) {
        if (error instanceof AppError) {
          throw error;
        }
        throw new AppError('issue-sync.offline', 'The service is not reachable');
      }
    };
    let res = await send();
    for (let tries = 0; res.status === 429 && tries < 5; tries++) {
      const seconds = Number(res.headers.get('Retry-After') || 10);
      if (!(seconds <= MAX_WAIT_S)) {
        break;
      }
      await new Promise((done) => setTimeout(done, seconds * 1000));
      res = await send();
    }
    if (res.status === 401 || res.status === 403) {
      throw new AppError('issue-sync.token', `HTTP ${res.status}`, { status: res.status });
    }
    if (!res.ok) {
      throw new AppError('issue-sync.http', `HTTP ${res.status}${await reasons(res)}`, { status: res.status });
    }
    const text = await res.text();
    return { data: (text ? JSON.parse(text) : {}) as T, link: res.headers.get('Link') ?? '' };
  };
}

export const basic = (user: string, token: string) => `Basic ${btoa(`${user}:${token}`)}`;
export const bearer = (token: string) => `Bearer ${token}`;
/** Looks a milestone up by title, once per repository and sync (a provider lives for one sync). */
export function milestoneIds<T>(load: (repo: Repo) => Promise<{ title: string; id: T }[]>) {
  const cache = new Map<string, Promise<{ title: string; id: T }[]>>();
  const list = (repo: Repo) => {
    if (!cache.has(repo.id)) {
      cache.set(repo.id, load(repo));
    }
    return cache.get(repo.id)!;
  };
  return {
    titles: async (repo: Repo) => (await list(repo)).map((m) => m.title),
    id: async (repo: Repo, title: string) => (title ? (await list(repo)).find((m) => m.title === title)?.id : undefined),
  };
}
