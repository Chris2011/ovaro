import { dates } from '@/plugin-api';
import { basic, caller, milestoneIds } from './http';
import type { Connection, Fetch, Issue, IssueValues, Provider, RemoteComment, Repo } from './types';

interface Named {
  id: number;
  name: string;
}
interface Status extends Named {
  is_closed?: boolean;
}
interface RmIssue {
  id: number;
  subject: string;
  description: string | null;
  status: Status;
  assigned_to?: Named;
  fixed_version?: Named;
  start_date?: string | null;
  due_date?: string | null;
  created_on: string;
  updated_on: string;
  journals?: Journal[];
  allowed_statuses?: Status[];
}
interface Journal {
  id: number;
  user?: Named;
  notes?: string | null;
  private_notes?: boolean;
  created_on: string;
}

const PAGE = 100;
// shortcut: the 5,000 newest tickets of a project, read only those changed since the last sync when one has more
const PAGES = 50;

const text = (s: string | null | undefined) => (s ?? '').replaceAll('\r\n', '\n');

/**
 * Redmine: projects, tickets, versions (as `milestone`) and notes (as comments). It has no labels. The API key logs in
 * as the user name, which the Ovaro server's relay passes on. A workflow there may allow only some statuses.
 */
export function redmine(c: Connection, fetcher: Fetch): Provider {
  const site = c.url.replace(/\/+$/, '');
  const call = caller(site, basic(c.token, 'ovaro'), fetcher);
  const pages = async <T>(path: string, key: string): Promise<T[]> => {
    const out: T[] = [];
    for (let page = 0; page < PAGES; page++) {
      const { data } = await call<Record<string, unknown> & { total_count?: number }>(`${path}limit=${PAGE}&offset=${page * PAGE}`);
      const part = (data[key] as T[] | undefined) ?? [];
      out.push(...part);
      if (part.length < PAGE || out.length >= (data.total_count ?? Infinity)) {
        break;
      }
    }
    return out;
  };
  let known: Promise<Status[]> | undefined;
  const statuses = () => (known ??= call<{ issue_statuses: Status[] }>('/issue_statuses.json').then((r) => r.data.issue_statuses));
  const issue = (i: RmIssue, all: Status[]): Issue => ({
    key: String(i.id),
    title: i.subject,
    body: text(i.description),
    closed: !!(all.find((s) => s.id === i.status.id)?.is_closed ?? i.status.is_closed),
    assignee: i.assigned_to ? String(i.assigned_to.id) : '',
    assigneeName: i.assigned_to?.name,
    milestone: i.fixed_version?.name ?? '',
    start: i.start_date ?? '',
    due: i.due_date ?? '',
    url: `${site}/issues/${i.id}`,
    updatedAt: i.updated_on,
    // it does not say how many notes there are, but a ticket nobody touched has none
    commentCount: i.created_on === i.updated_on ? 0 : undefined,
  });
  const get = async (key: string, include = '') =>
    (await call<{ issue: RmIssue }>(`/issues/${key}.json${include && `?include=${include}`}`)).data.issue;
  const put = (key: string, values: object) => call(`/issues/${key}.json`, { method: 'PUT', body: { issue: values } });
  /** The first status into (or out of) "closed" that the workflow allows; Redmine before 5.0 does not say which. */
  const setClosed = async (key: string, closed: boolean) => {
    const allowed = (await get(key, 'allowed_statuses')).allowed_statuses;
    const status = (allowed?.length ? allowed : await statuses()).find((s) => !!s.is_closed === closed);
    if (status) {
      await put(key, { status_id: status.id });
    }
  };
  // a closed or locked version takes no tickets
  const versions = milestoneIds(async (repo) =>
    (await call<{ versions: (Named & { status: string })[] }>(`/projects/${repo.id}/versions.json`)).data.versions
      .filter((v) => v.status === 'open')
      .map((v) => ({ title: v.name, id: v.id })),
  );
  /** Assignee, version and dates only when they change: each may need its own permission there. '' clears one. */
  const changed = async (repo: Repo, v: IssueValues, i?: Issue) => ({
    ...(v.assignee === (i?.assignee ?? '') ? {} : { assigned_to_id: v.assignee }),
    ...(v.milestone === (i?.milestone ?? '') ? {} : { fixed_version_id: (await versions.id(repo, v.milestone)) ?? '' }),
    ...((v.start ?? '') === (i?.start ?? '') ? {} : { start_date: v.start ?? '' }),
    ...((v.due ?? '') === (i?.due ?? '') ? {} : { due_date: v.due ?? '' }),
  });
  const comment = (j: Journal): RemoteComment => ({
    id: String(j.id),
    author: j.user ? String(j.user.id) : '',
    authorName: j.user?.name ?? '',
    body: text(j.notes),
    createdAt: j.created_on,
  });
  /** Notes of a ticket: not the mere changes of fields, and no private ones – everyone in the workspace reads comments. */
  const notes = async (key: string) =>
    ((await get(key, 'journals')).journals ?? []).filter((j) => j.notes && !j.private_notes).map(comment);
  return {
    repos: async () =>
      (await pages<Named & { identifier: string; status?: number }>('/projects.json?', 'projects'))
        .filter((p) => (p.status ?? 1) === 1)
        .map((p) => ({ id: String(p.id), name: p.name, url: `${site}/projects/${p.identifier}` })),
    // without the tickets of subprojects: those are projects of their own
    issues: async (repo) => {
      const all = await statuses();
      return (
        await pages<RmIssue>(
          `/issues.json?project_id=${repo.id}&subproject_id=!*&status_id=*&sort=${encodeURIComponent('id:desc')}&`,
          'issues',
        )
      ).map((i) => issue(i, all));
    },
    activity: async () => [],
    milestones: versions.titles,
    create: async (repo, v) => {
      // Redmine may start a ticket today by itself and then refuse a due date in the past
      const start = !v.start && v.due && v.due < dates.today() ? { start_date: v.due } : {};
      const { data } = await call<{ issue: RmIssue }>('/issues.json', {
        body: { issue: { project_id: Number(repo.id), subject: v.title, description: v.body, ...start, ...(await changed(repo, v)) } },
      });
      if (v.closed) {
        await setClosed(String(data.issue.id), true);
      }
      return issue(data.issue, await statuses());
    },
    update: async (repo, i, v) => {
      await put(i.key, { subject: v.title, description: v.body, ...(await changed(repo, v, i)) });
      if (v.closed !== i.closed) {
        await setClosed(i.key, v.closed);
      }
      return issue(await get(i.key), await statuses());
    },
    comments: async (_repo, i) => notes(i.key),
    // a note is a change of the ticket: the newest one is ours
    comment: async (_repo, i, body) => {
      await put(i.key, { notes: body });
      return (await notes(i.key)).at(-1)!;
    },
  };
}
