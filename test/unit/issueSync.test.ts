import { describe, expect, it, vi } from 'vitest';
import type { Workspace } from '@/plugin-api';
import { applyIncoming, commentWork, emptyLinks, merge, planSync, resolve, type Links } from '../../plugins/issue-sync/src/engine';
import { createHookListener, hookUrl, newHookKey } from '../../plugins/issue-sync/src/hooks';
import { providerFor } from '../../plugins/issue-sync/src/providers';
import type { Connection, Fetch, Issue } from '../../plugins/issue-sync/src/types';
import { createWorkspace } from '@/workspace/schema';

const values = (title: string, closed = false, labels: string[] = [], body = '', assignee = '', milestone = '') => ({
  title,
  body,
  closed,
  labels,
  assignee,
  milestone,
});
const known = { projectId: 'p', people: {} as Record<string, string>, milestones: [] as string[] };
const issue = (key: string, title: string, closed = false, labels: string[] = []): Issue => ({
  key,
  url: `https://example.test/${key}`,
  ...values(title, closed, labels),
});

describe('issue sync: merge', () => {
  it('takes the side that changed, keeps both when they agree, and flags a conflict without overwriting', () => {
    const base = values('A', false, ['bug']);
    expect(merge('t', base, values('B', false, ['bug']), base)).toMatchObject({ local: {}, remote: values('B', false, ['bug']) });
    expect(merge('t', base, base, values('C', true, ['bug']))).toMatchObject({ local: { title: 'C', closed: true }, remote: undefined });
    // labels compare as a set
    expect(
      merge('t', values('A', false, ['a', 'b']), values('A', false, ['b', 'a']), values('A', false, ['a', 'b'])).remote,
    ).toBeUndefined();
    const both = merge('t', base, values('Mine'), values('Theirs'));
    expect(both.conflicts).toEqual([{ taskId: 't', field: 'title', mine: 'Mine', theirs: 'Theirs' }]);
    expect(both.local.title).toBeUndefined();
    expect(both.remote).toBeUndefined();
    // labels changed only here: they go out, the title stays in conflict
    expect(merge('t', base, values('Mine', false, []), values('Theirs', false, ['bug'])).remote?.labels).toEqual([]);
  });

  it('resolving moves the base to the losing side, so the next merge carries the winner over', () => {
    const links: Links = { ...emptyLinks(), tasks: { t: { projectId: 'p', key: '1', url: '', base: values('A') } } };
    links.conflicts = [{ taskId: 't', field: 'title', mine: 'Mine', theirs: 'Theirs' }];
    resolve(links, 't', 'title', 'theirs');
    expect(links.conflicts).toEqual([]);
    expect(merge('t', links.tasks.t!.base, values('Mine'), values('Theirs')).local.title).toBe('Theirs');
  });
});

describe('issue sync: a project', () => {
  const setup = () => {
    const ws = createWorkspace('Test') as Workspace;
    ws.projects.p = { ...Object.values(ws.projects)[0]!, id: 'p', kind: 'project', name: 'repo', sectionIds: ['s'] };
    ws.sections.s = { id: 's', projectId: 'p', name: 'Tickets', taskIds: [] };
    let n = 0;
    const deps = { newId: () => `id${++n}`, now: () => '2026-12-03T00:00:00.000Z', colorAt: () => 'blue' as const };
    return { ws, deps };
  };

  it('imports issues as tasks with labels as tags, then sends a new task out only when live', () => {
    const { ws, deps } = setup();
    const links: Links = {
      ...emptyLinks(),
      projects: { p: { connectionId: 'c', repo: { id: 'o/r', name: 'o/r', url: '' }, live: false } },
    };
    const plan = planSync(ws, links, known, [issue('1', 'Fix login', false, ['bug']), issue('2', 'Old', true)], false);
    const { created } = applyIncoming(ws, 'p', plan, known, deps);
    const fix = ws.tasks[created['1']!]!;
    expect([fix.name, fix.completed, fix.tagIds.map((id) => ws.tags[id]!.name)]).toEqual(['Fix login', false, ['bug']]);
    expect(ws.tasks[created['2']!]!.completed).toBe(true);
    expect(ws.sections.s!.taskIds).toHaveLength(2);
    for (const [key, id] of Object.entries(created)) {
      links.tasks[id] = { projectId: 'p', key, url: '', base: key === '1' ? values('Fix login', false, ['bug']) : values('Old', true) };
    }

    // a task made here: not sent while the sync is off, sent once it is on
    ws.tasks.local = { ...fix, id: 'local', name: 'New here', tagIds: [] };
    ws.sections.s!.taskIds.push('local');
    expect(planSync(ws, links, known, [issue('1', 'Fix login', false, ['bug']), issue('2', 'Old', true)], false).push).toEqual([]);
    const live = planSync(ws, links, known, [issue('1', 'Fix login', false, ['bug']), issue('2', 'Old', true)], true);
    expect(live.push).toEqual([{ taskId: 'local', values: values('New here') }]);
    expect(live.create).toEqual([]);
  });

  it('keeps a change made here while the sync was off, and sends it once the sync is on', () => {
    const { ws, deps } = setup();
    const links: Links = emptyLinks();
    const { created } = applyIncoming(ws, 'p', { create: [issue('1', 'A')], pull: [] }, known, deps);
    const id = created['1']!;
    links.tasks[id] = { projectId: 'p', key: '1', url: '', base: values('A') };
    ws.tasks[id]!.name = 'B';
    const off = planSync(ws, links, known, [issue('1', 'A')], false);
    expect(off.push).toEqual([]);
    expect(off.bases[id]!.title).toBe('A');
    expect(planSync(ws, links, known, [issue('1', 'A')], true).push[0]!.values.title).toBe('B');
  });

  it('assignees become people here (found by name or new), milestones become sections; both go back out', () => {
    const { ws, deps } = setup();
    const ada = Object.values(ws.users)[0]!;
    const people: Record<string, string> = {};
    const k = { projectId: 'p', people, milestones: ['v1', 'v2'] };
    const applied = applyIncoming(
      ws,
      'p',
      {
        create: [
          { ...issue('1', 'A'), assignee: 'ada-gh', milestone: 'v1' },
          { ...issue('2', 'B'), assignee: 'bo-gh' },
        ],
        pull: [],
        names: { 'ada-gh': ada.name.toUpperCase(), 'bo-gh': 'Bo' },
      },
      k,
      {
        ...deps,
        newId: (() => {
          let n = 0;
          return () => `n${++n}`;
        })(),
      },
    );
    Object.assign(people, applied.people);
    // names come with the issues: Ada is found by name, Bo is new
    expect(applied.people['ada-gh']).toBe(ada.id);
    const a = ws.tasks[applied.created['1']!]!;
    const b = ws.tasks[applied.created['2']!]!;
    expect(ws.sections[a.memberships[0]!.sectionId]!.name).toBe('v1');
    expect(ws.sections[b.memberships[0]!.sectionId]!.name).toBe('Tickets');
    expect(ws.users[b.assigneeId!]!.name).toBe('Bo');
    const links: Links = emptyLinks();
    links.tasks[a.id] = { projectId: 'p', key: '1', url: '', base: values('A', false, [], '', 'ada-gh', 'v1') };
    links.tasks[b.id] = { projectId: 'p', key: '2', url: '', base: values('B', false, [], '', 'bo-gh') };
    // here: A goes to Bo and into the "Tickets" section (no milestone); B goes to Cy, whom the service does not know,
    // and into a section that is no milestone – both hold their old value
    a.assigneeId = b.assigneeId;
    ws.sections[a.memberships[0]!.sectionId]!.taskIds = [];
    a.memberships[0]!.sectionId = 's';
    ws.users.cy = { ...ada, id: 'cy', name: 'Cy' };
    b.assigneeId = 'cy';
    ws.sections.doing = { id: 'doing', projectId: 'p', name: 'Doing', taskIds: [b.id] };
    b.memberships[0]!.sectionId = 'doing';
    const plan = planSync(
      ws,
      links,
      k,
      [
        { ...issue('1', 'A'), assignee: 'ada-gh', milestone: 'v1' },
        { ...issue('2', 'B'), assignee: 'bo-gh' },
      ],
      true,
    );
    expect(plan.push).toMatchObject([{ taskId: a.id, values: values('A', false, [], '', 'bo-gh', '') }]);
  });

  it('reads comments only of issues that changed, and sends comments made here only when live', () => {
    const { ws } = setup();
    ws.tasks.t = { ...Object.values(ws.tasks)[0]!, id: 't', memberships: [{ projectId: 'p', sectionId: 's' }] } as never;
    const links: Links = { ...emptyLinks(), tasks: { t: { projectId: 'p', key: '1', url: '', base: values('A'), seenAt: 'old' } } };
    ws.stories.c1 = {
      id: 'c1',
      target: { type: 'task', id: 't' },
      kind: 'comment',
      authorId: ws.meId,
      text: 'Hi',
      createdAt: '',
      likes: [],
    };
    const fresh = { ...issue('1', 'A'), updatedAt: 'new' };
    expect(commentWork(ws, links, 'p', [{ ...fresh, updatedAt: 'old' }], true).read).toEqual([]);
    expect(commentWork(ws, links, 'p', [{ ...fresh, commentCount: 0 }], true).read).toEqual([]);
    const work = commentWork(ws, links, 'p', [fresh], true);
    expect(work.read.map((r) => r.taskId)).toEqual(['t']);
    expect(work.send).toEqual([{ taskId: 't', issue: fresh, storyId: 'c1', body: 'Hi' }]);
    expect(commentWork(ws, links, 'p', [fresh], false).send).toEqual([]);
    links.comments.c1 = { taskId: 't', id: '99' };
    expect(commentWork(ws, links, 'p', [fresh], true).send).toEqual([]);
  });

  it('a board list as first section counts as its milestone; dates come in and go out', () => {
    const { ws, deps } = setup();
    ws.sections.s!.name = 'To do';
    const board = { ...known, milestones: ['To do', 'Done'] };
    const card = { ...issue('1', 'A'), milestone: 'To do', start: '', due: '2026-12-24' };
    const { created } = applyIncoming(ws, 'p', { create: [card], pull: [] }, board, deps);
    const task = ws.tasks[created['1']!]!;
    expect([task.dueOn, task.startOn, task.memberships[0]!.sectionId]).toEqual(['2026-12-24', undefined, 's']);
    const links: Links = { ...emptyLinks(), tasks: { [task.id]: { projectId: 'p', key: '1', url: '', base: card } } };
    expect(planSync(ws, links, board, [card], true)).toMatchObject({ push: [], pull: [] });
    task.dueOn = undefined;
    expect(planSync(ws, links, board, [card], true).push[0]!.values).toMatchObject({ milestone: 'To do', due: undefined });
  });

  it('a field the service does not have stays out: the task keeps its tags and dates', () => {
    const { ws, deps } = setup();
    const { created } = applyIncoming(ws, 'p', { create: [issue('1', 'A')], pull: [] }, known, deps);
    const id = created['1']!;
    ws.tags.x = { id: 'x', name: 'mine', color: 'blue' };
    Object.assign(ws.tasks[id]!, { tagIds: ['x'], dueOn: '2026-12-24' });
    const bare = { ...issue('1', 'A'), labels: undefined };
    const links: Links = { ...emptyLinks(), tasks: { [id]: { projectId: 'p', key: '1', url: '', base: values('A', false, ['mine']) } } };
    expect(planSync(ws, links, known, [bare], true)).toMatchObject({ push: [], pull: [], conflicts: [] });
  });

  it('a task whose issue was deleted there stays linked, so it does not come back as a new issue', () => {
    const { ws, deps } = setup();
    const { created } = applyIncoming(ws, 'p', { create: [issue('1', 'A')], pull: [] }, known, deps);
    const links: Links = { ...emptyLinks(), tasks: { [created['1']!]: { projectId: 'p', key: '1', url: '', base: values('A') } } };
    expect(planSync(ws, links, known, [], true)).toMatchObject({ push: [], unlink: [] });
  });

  it('drops the link of a deleted task without deleting anything on the other side', () => {
    const { ws } = setup();
    const links: Links = { ...emptyLinks(), tasks: { gone: { projectId: 'p', key: '9', url: '', base: values('x') } } };
    const plan = planSync(ws, links, known, [], true);
    expect(plan.unlink).toEqual(['gone']);
    expect(plan.push).toEqual([]);
  });
});

describe('issue sync: providers', () => {
  /** A fake service: answers by "METHOD path", records what was sent. */
  const fake = (routes: Record<string, unknown>) => {
    const sent: { key: string; body?: unknown; auth?: string }[] = [];
    const fetcher: Fetch = async (url, init) => {
      const path = url.replace(/^https?:\/\/[^/]+/, '');
      const key = `${init?.method ?? 'GET'} ${path}`;
      sent.push({
        key,
        body: init?.body ? JSON.parse(init.body as string) : undefined,
        auth: (init?.headers as Record<string, string> | undefined)?.Authorization,
      });
      const hit = Object.entries(routes).find(([k]) => key.startsWith(k));
      if (!hit) {
        return new Response('{}', { status: 404 });
      }
      return new Response(JSON.stringify(hit[1]), { status: 200 });
    };
    return { fetcher, sent };
  };
  const conn = (provider: Connection['provider'], url = '', user = ''): Connection => ({ id: 'c', provider, url, user, token: 'tok' });
  const repo = { id: 'o/r', name: 'o/r', url: '' };

  it('GitHub: issues without pull requests, and a closed issue is created then closed', async () => {
    const { fetcher, sent } = fake({
      'GET /repos/o/r/issues': [
        { number: 1, title: 'Bug', body: null, state: 'open', html_url: 'u1', labels: [{ name: 'bug' }] },
        { number: 2, title: 'A PR', body: '', state: 'open', html_url: 'u2', labels: [], pull_request: {} },
      ],
      'POST /repos/o/r/issues': { number: 3, title: 'New', body: '', state: 'open', html_url: 'u3', labels: [] },
      'PATCH /repos/o/r/issues/3': { number: 3, title: 'New', body: '', state: 'closed', html_url: 'u3', labels: [] },
    });
    const gh = providerFor(conn('github', 'https://github.com'), fetcher);
    expect(await gh.issues(repo)).toEqual([
      { key: '1', title: 'Bug', body: '', closed: false, labels: ['bug'], assignee: '', milestone: '', url: 'u1' },
    ]);
    expect((await gh.create(repo, values('New', true))).closed).toBe(true);
    expect(sent.map((s) => s.key)).toEqual([
      'GET /repos/o/r/issues?state=all&per_page=100',
      'POST /repos/o/r/issues',
      'PATCH /repos/o/r/issues/3',
    ]);
    expect(sent[0]!.auth).toBe('Bearer tok');
  });

  it('GitHub: assignee and milestone go out by login and number; comments come in and go out', async () => {
    const { fetcher, sent } = fake({
      'GET /repos/o/r/milestones': [{ title: 'v1', number: 4 }],
      'PATCH /repos/o/r/issues/1': {
        number: 1,
        title: 'T',
        body: '',
        state: 'open',
        html_url: 'u',
        labels: [],
        assignee: { login: 'ada' },
      },
      'GET /repos/o/r/issues/1/comments': [{ id: 7, user: { login: 'bo' }, body: 'Looks good', created_at: '2026-12-01T00:00:00Z' }],
      'POST /repos/o/r/issues/1/comments': { id: 8, user: { login: 'ada' }, body: 'Thanks', created_at: '2026-12-02T00:00:00Z' },
    });
    const gh = providerFor(conn('github', 'https://github.com'), fetcher);
    const i = { ...issue('1', 'T'), assignee: '', milestone: '' };
    expect(await gh.milestones(repo)).toEqual(['v1']);
    expect((await gh.update(repo, i, values('T', false, [], '', 'ada', 'v1'))).assignee).toBe('ada');
    expect(sent.find((x) => x.key.startsWith('PATCH'))!.body).toMatchObject({ assignees: ['ada'], milestone: 4 });
    expect(await gh.comments(repo, i)).toEqual([
      { id: '7', author: 'bo', authorName: 'bo', body: 'Looks good', createdAt: '2026-12-01T00:00:00Z' },
    ]);
    expect((await gh.comment(repo, i, 'Thanks')).id).toBe('8');
  });

  it('GitLab: state and labels map, a change closes through state_event', async () => {
    const { fetcher, sent } = fake({
      'GET /api/v4/projects/42/issues': [{ iid: 7, title: 'T', description: 'D', state: 'closed', labels: ['x'], web_url: 'w' }],
      'PUT /api/v4/projects/42/issues/7': { iid: 7, title: 'T2', description: 'D', state: 'opened', labels: [], web_url: 'w' },
    });
    const gl = providerFor(conn('gitlab', 'https://gitlab.example'), fetcher);
    const [i] = await gl.issues({ id: '42', name: 'g/r', url: '' });
    expect(i).toMatchObject({ key: '7', closed: true, labels: ['x'], body: 'D' });
    await gl.update({ id: '42', name: 'g/r', url: '' }, i!, values('T2'));
    expect(sent[1]!.body).toMatchObject({ title: 'T2', state_event: 'reopen', labels: '' });
  });

  it('Bitbucket: a repository without an issue tracker has no tickets; user and token log in', async () => {
    const { fetcher, sent } = fake({});
    const bb = providerFor(conn('bitbucket', '', 'me'), fetcher);
    expect(await bb.issues(repo)).toEqual([]);
    expect(sent[0]!.auth).toBe(`Basic ${btoa('me:tok')}`);
  });

  it('Jira: done is a status category, and closing goes through a transition', async () => {
    const jiraIssue = (done: boolean) => ({
      key: 'AB-1',
      fields: { summary: 'S', description: null, labels: [], status: { statusCategory: { key: done ? 'done' : 'new' } } },
    });
    const { fetcher, sent } = fake({
      'GET /rest/api/2/search/jql': { issues: [jiraIssue(false)] },
      'PUT /rest/api/2/issue/AB-1': {},
      'GET /rest/api/2/issue/AB-1/transitions': {
        transitions: [
          { id: '11', to: { statusCategory: { key: 'indeterminate' } } },
          { id: '31', to: { statusCategory: { key: 'done' } } },
        ],
      },
      'POST /rest/api/2/issue/AB-1/transitions': {},
      'GET /rest/api/2/issue/AB-1': jiraIssue(true),
    });
    const jira = providerFor(conn('jira', 'https://acme.atlassian.net', 'me@acme.test'), fetcher);
    const [i] = await jira.issues({ id: 'AB', name: 'AB', url: '' });
    expect(i).toMatchObject({ key: 'AB-1', closed: false, url: 'https://acme.atlassian.net/browse/AB-1' });
    expect((await jira.update({ id: 'AB', name: 'AB', url: '' }, i!, values('S', true))).closed).toBe(true);
    expect(sent.find((s) => s.key === 'POST /rest/api/2/issue/AB-1/transitions')?.body).toEqual({ transition: { id: '31' } });
    // assignee and fix version unchanged: not sent (they need their own permission there)
    const put = sent.find((s) => s.key === 'PUT /rest/api/2/issue/AB-1')!.body as { fields: object };
    expect(put.fields).not.toHaveProperty('assignee');
  });

  it('with the relay, every call goes to the Ovaro server, which gets the real call to make', async () => {
    const { fetcher, sent } = fake({ 'POST /api/relay': { issues: [] } });
    const jira = providerFor({ ...conn('jira', 'https://acme.atlassian.net', 'me@acme.test'), relay: true }, fetcher);
    expect(await jira.issues({ id: 'AB', name: 'AB', url: '' })).toEqual([]);
    expect(sent[0]!.key).toBe('POST /api/relay');
    const call = sent[0]!.body as { url: string; method: string; headers: Record<string, string> };
    expect(call.url.startsWith('https://acme.atlassian.net/rest/api/2/search/jql')).toBe(true);
    expect([call.method, call.headers.Authorization]).toEqual(['GET', `Basic ${btoa('me@acme.test:tok')}`]);
  });

  it('a relay that refuses says why instead of "offline"', async () => {
    const fetcher: Fetch = async () => new Response('{}', { status: 403, headers: { 'X-Ovaro-Relay-Error': 'host' } });
    const jira = providerFor({ ...conn('jira', 'https://acme.atlassian.net', 'me'), relay: true }, fetcher);
    await expect(jira.repos()).rejects.toMatchObject({ code: 'issue-sync.relayHost' });
  });
});

describe('instant updates', () => {
  it('listens to the webhooks of live projects; signals close together make one sync', () => {
    vi.useFakeTimers();
    const opened: { url: string; closed: boolean; onmessage?: () => void }[] = [];
    class FakeSource {
      url: string;
      closed = false;
      onmessage?: () => void;
      constructor(url: string) {
        this.url = url;
        opened.push(this);
      }
      close() {
        this.closed = true;
      }
    }
    const synced: string[] = [];
    const hooks = createHookListener((id) => synced.push(id), FakeSource as unknown as typeof EventSource, 2000);
    const key = newHookKey();
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    const hook = { url: 'https://ovaro.test', key };
    expect(hookUrl(hook)).toBe(`https://ovaro.test/hooks/${key}`);
    const links: Links = emptyLinks();
    const repo = { id: 'r', name: 'r', url: '' };
    links.projects = { p1: { connectionId: 'c', repo, live: true, hook }, p2: { connectionId: 'c', repo, live: false, hook } };
    hooks.update(links);
    // only the live project listens, on the Ovaro server's stream (its session cookie decides)
    expect(opened.map((s) => s.url)).toEqual([`https://ovaro.test/api/hooks/${key}/events`]);
    opened[0]!.onmessage!();
    opened[0]!.onmessage!();
    vi.advanceTimersByTime(2000);
    expect(synced).toEqual(['p1']);
    // the same links again: nothing new opens; a new key opens a new stream; off closes it
    hooks.update(links);
    expect(opened).toHaveLength(1);
    links.projects.p1!.hook = { ...hook, key: newHookKey() };
    hooks.update(links);
    expect([opened.length, opened[0]!.closed]).toEqual([2, true]);
    links.projects.p1!.live = false;
    hooks.update(links);
    expect(opened[1]!.closed).toBe(true);
    hooks.stop();
    vi.useRealTimers();
  });
});
