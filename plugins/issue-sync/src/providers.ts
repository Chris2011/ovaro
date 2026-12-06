import { AppError } from '@/plugin-api';
import type { Activity, Connection, Fetch, Issue, IssueValues, Provider, ProviderId, Relay, RemoteComment, Repo } from './types';

/** Pages fetched at most per list (100 items each): enough for a team, bounded for a huge account. */
const MAX_PAGES = 10;

type Json = Record<string, unknown>;
type Call = <T = Json>(path: string, init?: { method?: string; body?: unknown }) => Promise<{ data: T; link: string }>;

/** One authorised JSON call; offline, a bad token and other HTTP errors become AppErrors with a code. */
function caller(base: string, auth: string, fetcher: Fetch, extra: Record<string, string> = {}): Call {
  return async <T>(path: string, init: { method?: string; body?: unknown } = {}) => {
    let res: Response;
    try {
      res = await fetcher(path.startsWith('http') ? path : base + path, {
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
    if (res.status === 401 || res.status === 403) {
      throw new AppError('issue-sync.token', `HTTP ${res.status}`, { status: res.status });
    }
    if (!res.ok) {
      throw new AppError('issue-sync.http', `HTTP ${res.status}`, { status: res.status });
    }
    const text = await res.text();
    return { data: (text ? JSON.parse(text) : {}) as T, link: res.headers.get('Link') ?? '' };
  };
}

const basic = (user: string, token: string) => `Basic ${btoa(`${user}:${token}`)}`;
const bearer = (token: string) => `Bearer ${token}`;
/** The next page from a `Link: <…>; rel="next"` header (GitHub, GitLab). */
const nextLink = (link: string) => /<([^>]+)>;\s*rel="next"/.exec(link)?.[1];

/** Looks a milestone up by title, once per repository and sync (a provider lives for one sync). */
function milestoneIds<T>(load: (repo: Repo) => Promise<{ title: string; id: T }[]>) {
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

/** Follows `Link` headers (GitHub, GitLab) up to MAX_PAGES. */
async function allPages<T>(call: Call, first: string): Promise<T[]> {
  const out: T[] = [];
  let url: string | undefined = first;
  for (let page = 0; url && page < MAX_PAGES; page++) {
    const { data, link } = await call<T[]>(url);
    out.push(...data);
    url = nextLink(link);
  }
  return out;
}

function github(c: Connection, fetcher: Fetch): Provider {
  const host = c.url.replace(/\/+$/, '');
  const base = /^https:\/\/(www\.)?github\.com$/.test(host) || !host ? 'https://api.github.com' : `${host}/api/v3`;
  const call = caller(base, bearer(c.token), fetcher, { Accept: 'application/vnd.github+json' });
  type GhIssue = {
    number: number;
    title: string;
    body: string | null;
    state: string;
    html_url: string;
    labels: { name: string }[];
    pull_request?: unknown;
    assignee?: { login: string } | null;
    milestone?: { title: string } | null;
    updated_at?: string;
    comments?: number;
  };
  const issue = (i: GhIssue): Issue => ({
    key: String(i.number),
    title: i.title,
    body: i.body ?? '',
    closed: i.state === 'closed',
    labels: i.labels.map((l) => l.name),
    assignee: i.assignee?.login ?? '',
    assigneeName: i.assignee?.login,
    milestone: i.milestone?.title ?? '',
    url: i.html_url,
    updatedAt: i.updated_at,
    commentCount: i.comments,
  });
  const milestones = milestoneIds(async (repo) =>
    (await allPages<{ title: string; number: number }>(call, `/repos/${repo.id}/milestones?state=all&per_page=100`)).map((m) => ({
      title: m.title,
      id: m.number,
    })),
  );
  const fields = async (repo: Repo, v: IssueValues) => ({
    title: v.title,
    body: v.body,
    labels: v.labels,
    assignees: v.assignee ? [v.assignee] : [],
    milestone: (await milestones.id(repo, v.milestone)) ?? null,
  });
  type GhComment = { id: number; user: { login: string } | null; body: string | null; created_at: string };
  const comment = (r: GhComment): RemoteComment => ({
    id: String(r.id),
    author: r.user?.login ?? '',
    authorName: r.user?.login ?? '',
    body: r.body ?? '',
    createdAt: r.created_at,
  });
  return {
    repos: async () =>
      (await allPages<{ full_name: string; html_url: string; has_issues: boolean }>(call, '/user/repos?per_page=100&sort=updated')).map(
        (r) => ({
          id: r.full_name,
          name: r.full_name,
          url: r.html_url,
        }),
      ),
    // the issues list holds pull requests too; they stay on GitHub
    issues: async (repo) =>
      (await allPages<GhIssue>(call, `/repos/${repo.id}/issues?state=all&per_page=100`)).filter((i) => !i.pull_request).map(issue),
    activity: async (repo) => {
      const pulls = (
        await call<{ title: string; html_url: string; user: { login: string } | null; updated_at: string }[]>(
          `/repos/${repo.id}/pulls?state=open&per_page=50`,
        )
      ).data.map((p): Activity => ({
        kind: 'pull',
        title: p.title,
        url: p.html_url,
        author: p.user?.login ?? '',
        updatedAt: p.updated_at,
      }));
      const [owner, name] = repo.id.split('/');
      type Discussions = {
        data?: {
          repository?: { discussions?: { nodes: { title: string; url: string; updatedAt: string; author: { login: string } | null }[] } };
        };
      };
      // discussions only exist in GraphQL; a repository without them answers with none
      const discussions = await call<Discussions>('/graphql', {
        body: {
          query:
            'query($o:String!,$n:String!){repository(owner:$o,name:$n){discussions(first:30,states:OPEN,orderBy:{field:UPDATED_AT,direction:DESC}){nodes{title url updatedAt author{login}}}}}',
          variables: { o: owner, n: name },
        },
      }).then(
        (r) => r.data.data?.repository?.discussions?.nodes ?? [],
        () => [],
      );
      return [
        ...pulls,
        ...discussions.map((d): Activity => ({
          kind: 'discussion',
          title: d.title,
          url: d.url,
          author: d.author?.login ?? '',
          updatedAt: d.updatedAt,
        })),
      ];
    },
    create: async (repo, v) => {
      let created = issue((await call<GhIssue>(`/repos/${repo.id}/issues`, { body: await fields(repo, v) })).data);
      if (v.closed) {
        created = issue(
          (await call<GhIssue>(`/repos/${repo.id}/issues/${created.key}`, { method: 'PATCH', body: { state: 'closed' } })).data,
        );
      }
      return created;
    },
    update: async (repo, i, v) =>
      issue(
        (
          await call<GhIssue>(`/repos/${repo.id}/issues/${i.key}`, {
            method: 'PATCH',
            body: { ...(await fields(repo, v)), state: v.closed ? 'closed' : 'open' },
          })
        ).data,
      ),
    milestones: milestones.titles,
    comments: async (repo, i) => (await allPages<GhComment>(call, `/repos/${repo.id}/issues/${i.key}/comments?per_page=100`)).map(comment),
    comment: async (repo, i, body) =>
      comment((await call<GhComment>(`/repos/${repo.id}/issues/${i.key}/comments`, { body: { body } })).data),
  };
}

function gitlab(c: Connection, fetcher: Fetch): Provider {
  const call = caller(`${(c.url || 'https://gitlab.com').replace(/\/+$/, '')}/api/v4`, bearer(c.token), fetcher);
  type GlIssue = {
    iid: number;
    title: string;
    description: string | null;
    state: string;
    labels: string[];
    web_url: string;
    assignee?: { id: number; name: string } | null;
    milestone?: { title: string } | null;
    updated_at?: string;
    user_notes_count?: number;
  };
  const issue = (i: GlIssue): Issue => ({
    key: String(i.iid),
    title: i.title,
    body: i.description ?? '',
    closed: i.state === 'closed',
    labels: i.labels,
    assignee: i.assignee ? String(i.assignee.id) : '',
    assigneeName: i.assignee?.name,
    milestone: i.milestone?.title ?? '',
    url: i.web_url,
    updatedAt: i.updated_at,
    commentCount: i.user_notes_count,
  });
  const project = (repo: Repo) => `/projects/${encodeURIComponent(repo.id)}`;
  const milestones = milestoneIds(async (repo) =>
    allPages<{ title: string; id: number }>(call, `${project(repo)}/milestones?per_page=100`),
  );
  // 0 clears the assignee and the milestone
  const fields = async (repo: Repo, v: IssueValues) => ({
    title: v.title,
    description: v.body,
    labels: v.labels.join(','),
    assignee_ids: [Number(v.assignee) || 0],
    milestone_id: (await milestones.id(repo, v.milestone)) ?? 0,
  });
  type GlNote = { id: number; body: string; author: { id: number; name: string } | null; created_at: string; system?: boolean };
  const note = (n: GlNote): RemoteComment => ({
    id: String(n.id),
    author: n.author ? String(n.author.id) : '',
    authorName: n.author?.name ?? '',
    body: n.body,
    createdAt: n.created_at,
  });
  return {
    repos: async () =>
      (
        await allPages<{ id: number; path_with_namespace: string; web_url: string }>(
          call,
          '/projects?membership=true&per_page=100&order_by=last_activity_at',
        )
      ).map((p) => ({ id: String(p.id), name: p.path_with_namespace, url: p.web_url })),
    issues: async (repo) => (await allPages<GlIssue>(call, `${project(repo)}/issues?per_page=100&scope=all`)).map(issue),
    activity: async (repo) =>
      (
        await call<{ title: string; web_url: string; author: { username: string } | null; updated_at: string }[]>(
          `${project(repo)}/merge_requests?state=opened&per_page=50`,
        )
      ).data.map((m) => ({ kind: 'pull', title: m.title, url: m.web_url, author: m.author?.username ?? '', updatedAt: m.updated_at })),
    create: async (repo, v) => {
      let created = issue((await call<GlIssue>(`${project(repo)}/issues`, { body: await fields(repo, v) })).data);
      if (v.closed) {
        created = issue(
          (await call<GlIssue>(`${project(repo)}/issues/${created.key}`, { method: 'PUT', body: { state_event: 'close' } })).data,
        );
      }
      return created;
    },
    update: async (repo, i, v) =>
      issue(
        (
          await call<GlIssue>(`${project(repo)}/issues/${i.key}`, {
            method: 'PUT',
            body: { ...(await fields(repo, v)), state_event: v.closed ? 'close' : 'reopen' },
          })
        ).data,
      ),
    milestones: milestones.titles,
    // system notes ("changed the milestone") are not comments
    comments: async (repo, i) =>
      (await allPages<GlNote>(call, `${project(repo)}/issues/${i.key}/notes?per_page=100&sort=asc`)).filter((n) => !n.system).map(note),
    comment: async (repo, i, body) => note((await call<GlNote>(`${project(repo)}/issues/${i.key}/notes`, { body: { body } })).data),
  };
}

function bitbucket(c: Connection, fetcher: Fetch): Provider {
  const call = caller('https://api.bitbucket.org/2.0', c.user ? basic(c.user, c.token) : bearer(c.token), fetcher);
  type Page<T> = { values: T[]; next?: string };
  type BbUser = { account_id?: string; uuid?: string; display_name: string };
  type BbIssue = {
    id: number;
    title: string;
    content?: { raw?: string };
    state: string;
    links: { html: { href: string } };
    assignee?: BbUser | null;
    milestone?: { name: string } | null;
    updated_on?: string;
  };
  const DONE = ['resolved', 'closed', 'invalid', 'duplicate', 'wontfix'];
  const personId = (u?: BbUser | null) => u?.account_id ?? u?.uuid ?? '';
  const issue = (i: BbIssue): Issue => ({
    key: String(i.id),
    title: i.title,
    body: i.content?.raw ?? '',
    closed: DONE.includes(i.state),
    labels: [],
    assignee: personId(i.assignee),
    assigneeName: i.assignee?.display_name,
    milestone: i.milestone?.name ?? '',
    url: i.links.html.href,
    updatedAt: i.updated_on,
  });
  // a uuid is written in braces, an account id is not
  const person = (id: string) => (!id ? null : id.startsWith('{') ? { uuid: id } : { account_id: id });
  const fields = (v: IssueValues) => ({
    title: v.title,
    content: { raw: v.body },
    assignee: person(v.assignee),
    milestone: v.milestone ? { name: v.milestone } : null,
  });
  type BbComment = { id: number; content?: { raw?: string }; user?: BbUser | null; created_on: string };
  const comment = (r: BbComment): RemoteComment => ({
    id: String(r.id),
    author: personId(r.user),
    authorName: r.user?.display_name ?? '',
    body: r.content?.raw ?? '',
    createdAt: r.created_on,
  });
  /** No issue tracker (404): nothing there. */
  const orNone = <T>(e: unknown): T[] => {
    if (e instanceof AppError && e.code === 'issue-sync.http' && e.params?.status === 404) {
      return [];
    }
    throw e;
  };
  const pages = async <T>(first: string): Promise<T[]> => {
    const out: T[] = [];
    let url: string | undefined = first;
    for (let page = 0; url && page < MAX_PAGES; page++) {
      const { data }: { data: Page<T> } = await call<Page<T>>(url);
      out.push(...data.values);
      url = data.next;
    }
    return out;
  };
  return {
    repos: async () =>
      (await pages<{ full_name: string; links: { html: { href: string } } }>('/repositories?role=member&pagelen=100')).map((r) => ({
        id: r.full_name,
        name: r.full_name,
        url: r.links.html.href,
      })),
    // a repository without an issue tracker answers 404: then it simply has no tickets
    issues: async (repo) => (await pages<BbIssue>(`/repositories/${repo.id}/issues?pagelen=100`).catch(orNone<BbIssue>)).map(issue),
    activity: async (repo) =>
      (
        await call<Page<{ title: string; links: { html: { href: string } }; author: { display_name: string } | null; updated_on: string }>>(
          `/repositories/${repo.id}/pullrequests?state=OPEN&pagelen=50`,
        )
      ).data.values.map((p) => ({
        kind: 'pull',
        title: p.title,
        url: p.links.html.href,
        author: p.author?.display_name ?? '',
        updatedAt: p.updated_on,
      })),
    create: async (repo, v) =>
      issue(
        (
          await call<BbIssue>(`/repositories/${repo.id}/issues`, {
            body: { ...fields(v), state: v.closed ? 'resolved' : 'new' },
          })
        ).data,
      ),
    update: async (repo, i, v) =>
      issue(
        (
          await call<BbIssue>(`/repositories/${repo.id}/issues/${i.key}`, {
            method: 'PUT',
            body: { ...fields(v), state: v.closed ? 'resolved' : 'open' },
          })
        ).data,
      ),
    milestones: async (repo) =>
      (await pages<{ name: string }>(`/repositories/${repo.id}/milestones?pagelen=100`).catch(orNone<{ name: string }>)).map((m) => m.name),
    // a change of state is a comment without text there
    comments: async (repo, i) =>
      (await pages<BbComment>(`/repositories/${repo.id}/issues/${i.key}/comments?pagelen=100`)).filter((r) => r.content?.raw).map(comment),
    comment: async (repo, i, body) =>
      comment((await call<BbComment>(`/repositories/${repo.id}/issues/${i.key}/comments`, { body: { content: { raw: body } } })).data),
  };
}

function jira(c: Connection, fetcher: Fetch): Provider {
  const site = c.url.replace(/\/+$/, '');
  const call = caller(`${site}/rest/api/2`, basic(c.user, c.token), fetcher);
  type JiraIssue = {
    key: string;
    fields: {
      summary: string;
      description: string | null;
      labels: string[];
      status: { statusCategory: { key: string } };
      assignee?: { accountId: string; displayName: string } | null;
      fixVersions?: { name: string }[];
      updated?: string;
    };
  };
  const issue = (i: JiraIssue): Issue => ({
    key: i.key,
    title: i.fields.summary,
    body: i.fields.description ?? '',
    closed: i.fields.status.statusCategory.key === 'done',
    labels: i.fields.labels,
    assignee: i.fields.assignee?.accountId ?? '',
    assigneeName: i.fields.assignee?.displayName,
    milestone: i.fields.fixVersions?.[0]?.name ?? '',
    url: `${site}/browse/${i.key}`,
    updatedAt: i.fields.updated,
  });
  const FIELDS = 'summary,description,labels,status,assignee,fixVersions,updated';
  /** Assignee and fix version only when they change: both need their own permission there. */
  const people = (v: IssueValues, i?: Issue) => ({
    ...(v.assignee !== (i?.assignee ?? '') ? { assignee: v.assignee ? { accountId: v.assignee } : null } : {}),
    ...(v.milestone !== (i?.milestone ?? '') ? { fixVersions: v.milestone ? [{ name: v.milestone }] : [] } : {}),
  });
  type JiraComment = { id: string; author?: { accountId: string; displayName: string }; body: string; created: string };
  const comment = (r: JiraComment): RemoteComment => ({
    id: r.id,
    author: r.author?.accountId ?? '',
    authorName: r.author?.displayName ?? '',
    body: r.body,
    createdAt: r.created,
  });
  const get = async (key: string) => issue((await call<JiraIssue>(`/issue/${key}?fields=${FIELDS}`)).data);
  /** Jira changes the status only through a workflow transition: the first one into (or out of) "done". */
  const moveTo = async (key: string, closed: boolean) => {
    const { data } = await call<{ transitions: { id: string; to: { statusCategory: { key: string } } }[] }>(`/issue/${key}/transitions`);
    const step = data.transitions.find((t) => (t.to.statusCategory.key === 'done') === closed);
    if (step) {
      await call(`/issue/${key}/transitions`, { body: { transition: { id: step.id } } });
    }
  };
  return {
    repos: async () =>
      (await call<{ values: { key: string; name: string }[] }>('/project/search?maxResults=100')).data.values.map((p) => ({
        id: p.key,
        name: `${p.name} (${p.key})`,
        url: `${site}/browse/${p.key}`,
      })),
    issues: async (repo) => {
      const out: Issue[] = [];
      let token: string | undefined;
      for (let page = 0; page < MAX_PAGES; page++) {
        const jql = encodeURIComponent(`project = "${repo.id}" ORDER BY created ASC`);
        const { data } = await call<{ issues: JiraIssue[]; nextPageToken?: string }>(
          `/search/jql?jql=${jql}&fields=${FIELDS}&maxResults=100${token ? `&nextPageToken=${encodeURIComponent(token)}` : ''}`,
        );
        out.push(...data.issues.map(issue));
        token = data.nextPageToken;
        if (!token) {
          break;
        }
      }
      return out;
    },
    // Jira has no pull requests or discussions of its own
    activity: async () => [],
    create: async (repo, v) => {
      const { data } = await call<{ key: string }>('/issue', {
        body: {
          fields: {
            project: { key: repo.id },
            summary: v.title,
            description: v.body,
            labels: v.labels,
            issuetype: { name: 'Task' },
            ...people(v),
          },
        },
      });
      if (v.closed) {
        await moveTo(data.key, true);
      }
      return get(data.key);
    },
    update: async (_repo, i, v) => {
      await call(`/issue/${i.key}`, {
        method: 'PUT',
        body: { fields: { summary: v.title, description: v.body, labels: v.labels, ...people(v, i) } },
      });
      if (v.closed !== i.closed) {
        await moveTo(i.key, v.closed);
      }
      return get(i.key);
    },
    milestones: async (repo) => (await call<{ name: string }[]>(`/project/${repo.id}/versions`)).data.map((v) => v.name),
    comments: async (_repo, i) =>
      (await call<{ comments: JiraComment[] }>(`/issue/${i.key}/comment?maxResults=100`)).data.comments.map(comment),
    comment: async (_repo, i, body) => comment((await call<JiraComment>(`/issue/${i.key}/comment`, { body: { body } })).data),
  };
}

/**
 * A fetch through the team's sync server (`POST /relay`, ADR-008): the server makes the call and sends the answer back
 * as it is. Its own refusals (unknown token, host not allowed) carry X-Ovaro-Relay-Error.
 */
export const relayed =
  (relay: Relay, fetcher: Fetch): Fetch =>
  async (url, init) => {
    const res = await fetcher(`${relay.url}/relay`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${relay.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, method: init?.method ?? 'GET', headers: init?.headers, body: init?.body }),
    });
    const refused = res.headers.get('X-Ovaro-Relay-Error');
    if (refused) {
      throw new AppError(refused === 'token' ? 'issue-sync.relayToken' : 'issue-sync.relayHost', `Relay: ${refused}`);
    }
    return res;
  };

/** The sync server and token inside a team-sync invite code (base64 JSON { u, w, t }). */
export function relayFromInvite(code: string): Relay | undefined {
  try {
    const v = JSON.parse(atob(code.trim())) as { u?: string; t?: string };
    return v.u && v.t ? { url: v.u.replace(/\/+$/, ''), token: v.t } : undefined;
  } catch {
    return undefined;
  }
}

const FACTORIES: Record<ProviderId, (c: Connection, fetcher: Fetch) => Provider> = { github, gitlab, bitbucket, jira };

/** The API client of a connection. */
export const providerFor = (c: Connection, fetcher: Fetch = (url, init) => fetch(url, init)): Provider =>
  FACTORIES[c.provider](c, c.relay ? relayed(c.relay, fetcher) : fetcher);

/** Labels on the page and in the project badge. */
export const PROVIDER_LABEL: Record<ProviderId, string> = { github: 'GitHub', gitlab: 'GitLab', bitbucket: 'Bitbucket', jira: 'Jira' };

export const valuesOf = (i: IssueValues): IssueValues => ({
  title: i.title,
  body: i.body,
  closed: i.closed,
  labels: [...i.labels],
  assignee: i.assignee,
  milestone: i.milestone,
});
