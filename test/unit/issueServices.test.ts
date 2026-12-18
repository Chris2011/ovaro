import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PluginContext, Result, Workspace } from '@/plugin-api';
import { createWorkspace } from '@/workspace/schema';
import type { Links } from '../../plugins/issue-sync/src/engine';
import { issueSyncPlugin } from '../../plugins/issue-sync/src/index';
import { providerFor } from '../../plugins/issue-sync/src/providers';
import type { Fetch, Issue, IssueValues } from '../../plugins/issue-sync/src/types';
import { boardId } from '../../plugins/miro/src/board';

type Sent = { key: string; body: Record<string, unknown>; auth?: string };
type Answer = unknown | ((sent: Sent) => unknown);

/** A fake service: answers by "METHOD /path" (the longest match), records what was sent. A Response goes back as it is. */
function service(routes: Record<string, Answer>) {
  const sent: Sent[] = [];
  const fetcher: Fetch = async (url, init) => {
    const call: Sent = {
      key: `${init?.method ?? 'GET'} ${url.replace(/^https?:\/\/[^/]+/, '')}`,
      body: init?.body ? JSON.parse(init.body as string) : {},
      auth: (init?.headers as Record<string, string> | undefined)?.Authorization,
    };
    sent.push(call);
    const route = Object.keys(routes)
      .filter((k) => call.key.startsWith(k))
      .sort((a, b) => b.length - a.length)[0];
    const hit = route && routes[route];
    const data = typeof hit === 'function' ? (hit as (s: Sent) => unknown)(call) : hit;
    return data instanceof Response ? data : new Response(JSON.stringify(data ?? {}), { status: route ? 200 : 404 });
  };
  return { fetcher, sent, changes: () => sent.filter((s) => !s.key.startsWith('GET')) };
}
const valuesOf = (i: Issue, change: Partial<IssueValues>): IssueValues => ({ ...i, ...change });

const LISTS = [
  { id: 'l2', name: 'Done', closed: false, pos: 2 },
  { id: 'l0', name: 'Old', closed: true, pos: 0 },
  { id: 'l1', name: 'To do', closed: false, pos: 1 },
];
const card = (id: string, over: object = {}) => ({
  id,
  shortLink: `s${id}`,
  shortUrl: `https://trello.com/c/s${id}`,
  name: `Card ${id}`,
  desc: '',
  closed: false,
  dueComplete: false,
  start: null,
  due: null,
  idList: 'l1',
  labels: [],
  idMembers: [],
  badges: { comments: 0 },
  dateLastActivity: '2026-12-01T00:00:00Z',
  pos: 1,
  ...over,
});

describe('Trello', () => {
  const repo = { id: 'b1', name: 'Plans', url: '' };
  const connect = (fetcher: Fetch) => providerFor({ id: 'c', provider: 'trello', url: '', user: 'key', token: 'tok' }, fetcher);
  const due = new Date(2026, 11, 24, 9, 30).toISOString();

  it('reads a board: lists as sections in their order, done or archived cards as done, all pages', async () => {
    const full = Array.from({ length: 1000 }, (_, i) => card(`b${String(i).padStart(4, '0')}`, { idList: 'l2' }));
    const { fetcher, sent } = service({
      'GET /1/boards/b1/cards/all': (s: Sent) =>
        s.key.includes('before=bb') || s.key.includes('before=b0000')
          ? [
              card('a1', {
                labels: [{ id: 'x', name: '', color: 'green' }],
                idMembers: ['m1', 'm2'],
                members: [{ id: 'm1', fullName: 'Ada' }],
                due,
              }),
              card('a2', { closed: true, idList: 'l0' }),
            ]
          : full,
      'GET /1/boards/b1/lists/all': LISTS,
    });
    const trello = connect(fetcher);
    const issues = await trello.issues(repo);
    expect(issues).toHaveLength(1002);
    expect(issues[0]).toMatchObject({
      key: 'sa1',
      labels: ['green'],
      assignee: 'm1',
      assigneeName: 'Ada',
      milestone: 'To do',
      due: '2026-12-24',
      start: '',
      closed: false,
    });
    expect(issues.at(-1)).toMatchObject({ key: 'sa2', closed: true, milestone: 'Old' });
    expect(await trello.sections!(repo)).toEqual(['To do', 'Done']);
    expect(sent[0]!.auth).toBe('OAuth oauth_consumer_key="key", oauth_token="tok"');
  });

  it('sends only what changed: list, label, member; a new due day keeps the time of the old one', async () => {
    const before = card('a1', { idMembers: ['m1'], due, labels: [{ id: 'x', name: 'Bug', color: 'red' }] });
    const { fetcher, changes } = service({
      'GET /1/boards/b1/cards/all': [before],
      'GET /1/boards/b1/lists/all': LISTS,
      'GET /1/boards/b1/labels': [{ id: 'x', name: 'Bug', color: 'red' }],
      'POST /1/labels': { id: 'n', name: 'New', color: null },
      'PUT /1/cards/sa1': before,
      'DELETE /1/cards/sa1/idMembers/m1': [],
      'POST /1/cards/sa1/idMembers': [],
    });
    const trello = connect(fetcher);
    const [issue] = await trello.issues(repo);
    await trello.update(repo, issue!, valuesOf(issue!, { title: 'Renamed' }));
    expect(changes().splice(0)).toMatchObject([{ key: 'PUT /1/cards/sa1', body: { name: 'Renamed', desc: '' } }]);
    await trello.update(
      repo,
      issue!,
      valuesOf(issue!, { closed: true, milestone: 'Done', labels: ['bug', 'New'], assignee: 'm2', due: '2026-12-31' }),
    );
    expect(
      changes()
        .slice(1)
        .map((s) => [s.key, s.body]),
    ).toEqual([
      ['POST /1/labels', { name: 'New', color: null, idBoard: 'b1' }],
      [
        'PUT /1/cards/sa1',
        {
          name: 'Card a1',
          desc: '',
          dueComplete: true,
          due: new Date(2026, 11, 31, 9, 30).toISOString(),
          idList: 'l2',
          idLabels: ['x', 'n'],
        },
      ],
      ['DELETE /1/cards/sa1/idMembers/m1', {}],
      ['POST /1/cards/sa1/idMembers', { value: 'm2' }],
    ]);
  });

  it('waits and tries again when there were too many calls', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const { fetcher } = service({
      'GET /1/members/me/boards': () => (++calls === 1 ? new Response('', { status: 429 }) : [{ id: 'b1', name: 'Plans', shortUrl: 'u' }]),
    });
    const boards = connect(fetcher).repos();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await boards).toEqual([{ id: 'b1', name: 'Plans', url: 'u' }]);
    vi.useRealTimers();
  });
});

describe('Redmine', () => {
  const repo = { id: '7', name: 'Website', url: '' };
  const STATUSES = [
    { id: 1, name: 'New', is_closed: false },
    { id: 5, name: 'Closed', is_closed: true },
    { id: 6, name: 'Rejected', is_closed: true },
  ];
  const ticket = (over: object = {}) => ({
    id: 12,
    subject: 'Broken link',
    description: 'One\r\ntwo',
    status: { id: 1, name: 'New' },
    start_date: '2026-12-01',
    due_date: null,
    created_on: '2026-12-01T00:00:00Z',
    updated_on: '2026-12-02T00:00:00Z',
    ...over,
  });
  const connect = (fetcher: Fetch) =>
    providerFor({ id: 'c', provider: 'redmine', url: 'https://tickets.example.test/redmine/', user: '', token: 'KEY' }, fetcher);

  it('reads tickets without labels; the key logs in through the header the relay passes on', async () => {
    const { fetcher, sent } = service({
      'GET /redmine/issue_statuses.json': { issue_statuses: STATUSES },
      'GET /redmine/issues.json': {
        total_count: 1,
        issues: [ticket({ assigned_to: { id: 3, name: 'Ada' }, fixed_version: { id: 9, name: '2.0' } })],
      },
    });
    const [issue] = await connect(fetcher).issues(repo);
    expect(issue).toMatchObject({
      key: '12',
      body: 'One\ntwo',
      closed: false,
      assignee: '3',
      milestone: '2.0',
      start: '2026-12-01',
      due: '',
      url: 'https://tickets.example.test/redmine/issues/12',
    });
    expect(issue!.labels).toBeUndefined();
    expect(sent[0]!.auth).toBe(`Basic ${btoa('KEY:ovaro')}`);
    expect(sent.at(-1)!.key).toContain('project_id=7&subproject_id=!*&status_id=*');
  });

  it('closes with a status the workflow allows and sends only the fields that changed', async () => {
    const { fetcher, changes } = service({
      'GET /redmine/issue_statuses.json': { issue_statuses: STATUSES },
      'GET /redmine/projects/7/versions.json': {
        versions: [
          { id: 9, name: '2.0', status: 'open' },
          { id: 8, name: '1.0', status: 'closed' },
        ],
      },
      'GET /redmine/issues/12.json': { issue: ticket({ allowed_statuses: [STATUSES[0], STATUSES[2]] }) },
      'PUT /redmine/issues/12.json': {},
      'GET /redmine/issues.json': { total_count: 1, issues: [ticket()] },
    });
    const redmine = connect(fetcher);
    const [issue] = await redmine.issues(repo);
    expect(await redmine.milestones(repo)).toEqual(['2.0']);
    await redmine.update(repo, issue!, valuesOf(issue!, { closed: true, milestone: '2.0', due: '2026-12-24', start: undefined }));
    expect(changes().map((s) => s.body.issue)).toEqual([
      { subject: 'Broken link', description: 'One\ntwo', fixed_version_id: 9, start_date: '', due_date: '2026-12-24' },
      { status_id: 6 },
    ]);
  });

  it('takes notes as comments – no field changes, no private ones – and says why it refuses a ticket', async () => {
    const at = '2026-12-02T00:00:00Z';
    const { fetcher } = service({
      'GET /redmine/issues/12.json': {
        issue: ticket({
          journals: [
            { id: 1, user: { id: 3, name: 'Ada' }, notes: 'Looks good', private_notes: false, created_on: at },
            { id: 2, notes: '', created_on: at },
            { id: 3, notes: 'Between us', private_notes: true, created_on: at },
          ],
        }),
      },
      'POST /redmine/issues.json': () => new Response(JSON.stringify({ errors: ['Category cannot be blank'] }), { status: 422 }),
    });
    const redmine = connect(fetcher);
    expect(await redmine.comments(repo, { key: '12' } as Issue)).toEqual([
      { id: '1', author: '3', authorName: 'Ada', body: 'Looks good', createdAt: at },
    ]);
    await expect(redmine.create(repo, { title: 'T', body: '', closed: false, assignee: '', milestone: '' })).rejects.toMatchObject({
      code: 'issue-sync.http',
      message: 'HTTP 422: Category cannot be blank',
    });
  });
});

/** The whole plugin against a fake Trello, with just enough of an app around it. */
describe('a Trello board as a project', () => {
  afterEach(() => {
    void issueSyncPlugin.deactivate?.();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  async function setup() {
    vi.useFakeTimers();
    const cards = [card('a1'), card('a2', { idList: 'l2', pos: 2 })];
    const refuse = new Set<string>();
    const { fetcher, changes } = service({
      'GET /1/members/me/boards': [{ id: 'b1', name: 'Plans', shortUrl: 'https://trello.com/b/b1' }],
      'GET /1/boards/b1/cards/all': () => cards,
      'GET /1/boards/b1/lists/all': LISTS,
      'GET /1/boards/b1/labels': [],
      'PUT /1/cards/': (s: Sent) => {
        const found = cards.find((c) => s.key.endsWith(c.shortLink))!;
        return refuse.has(found.id) ? new Response('', { status: 400 }) : Object.assign(found, s.body);
      },
      'POST /1/cards': (s: Sent) => {
        cards.push(card(`n${cards.length}`, s.body));
        return cards.at(-1);
      },
    });
    vi.stubGlobal('fetch', fetcher);
    const ws = createWorkspace('Test') as Workspace;
    const stored = new Map<string, unknown>();
    const commands = new Map<string, (p: never) => unknown>();
    const register = () => ({ dispose: () => {} });
    const execute = async (id: string, params?: unknown): Promise<Result<unknown>> => {
      try {
        return { ok: true, value: await commands.get(id)!(params as never) };
      } catch (error) {
        return { ok: false, error: error as never };
      }
    };
    const ctx = {
      i18n: { registerMessages: register },
      ui: new Proxy({}, { get: () => register }),
      storage: {
        get: async (key: string, fallback: unknown) => structuredClone(stored.get(key) ?? fallback),
        set: async (key: string, value: unknown) => void stored.set(key, value),
      },
      workspace: { get: () => ws, on: register },
      services: { get: () => ({ mutate: (fn: (w: Workspace) => unknown) => fn(ws) }) },
      commands: { register: (c: { id: string; run: (p: never) => unknown }) => void commands.set(c.id, c.run), execute },
    } as unknown as PluginContext;
    await issueSyncPlugin.activate(ctx);
    const run = async <T>(id: string, params: unknown): Promise<T> => {
      const r = await execute(`issue-sync.${id}`, params);
      if (!r.ok) {
        throw r.error;
      }
      return r.value as T;
    };
    const connectionId = await run<string>('connect', { provider: 'trello', user: 'key', token: 'tok' });
    const [repo] = await run<unknown[]>('repos', { connectionId });
    const projectId = await run<string>('import', { connectionId, repo, live: true });
    const project = ws.projects[projectId]!;
    const taskOf = (name: string) => Object.values(ws.tasks).find((t) => t.name === name)!;
    const links = () => stored.get(`links:${ws.id}`) as Links;
    return { ws, run, cards, changes, refuse, projectId, project, taskOf, links };
  }

  it('comes in with its lists, sends nothing back by itself, then moves and creates cards', async () => {
    const { ws, run, cards, changes, projectId, project, taskOf } = await setup();
    expect(project.sectionIds.map((id) => ws.sections[id]!.name)).toEqual(['To do', 'Done']);
    expect([project.views, project.source?.label]).toEqual([['board', 'list'], 'Trello']);
    expect(changes()).toEqual([]);

    const [todo, done] = project.sectionIds as [string, string];
    const a1 = taskOf('Card a1');
    ws.sections[todo]!.taskIds = [];
    ws.sections[done]!.taskIds.push(a1.id);
    a1.memberships[0]!.sectionId = done;
    ws.tasks.new = { ...a1, id: 'new', name: 'Made here' };
    ws.sections[done]!.taskIds.push('new');
    await run('sync', { projectId });
    expect(cards.map((c) => [c.name, c.idList])).toEqual([
      ['Card a1', 'l2'],
      ['Card a2', 'l2'],
      ['Made here', 'l2'],
    ]);
    const before = changes().length;
    await run('sync', { projectId });
    expect(changes()).toHaveLength(before);
  });

  it('a change the service refuses is kept and goes out later; the others go out now', async () => {
    const { run, cards, refuse, projectId, taskOf } = await setup();
    const [a1, a2] = [taskOf('Card a1'), taskOf('Card a2')];
    a1.name = 'First';
    a2.name = 'Second';
    refuse.add('a1');
    await expect(run('sync', { projectId })).rejects.toMatchObject({ code: 'issue-sync.http', message: 'First: HTTP 400' });
    expect([cards[1]!.name, a1.name]).toEqual(['Second', 'First']);
    refuse.clear();
    await run('sync', { projectId });
    expect([cards[0]!.name, a1.name]).toEqual(['First', 'First']);
  });

  it('a conflict stays one when another field of the same task goes out', async () => {
    const { run, cards, projectId, taskOf, links } = await setup();
    const a1 = taskOf('Card a1');
    a1.name = 'Here';
    a1.notes = 'Only here';
    cards[0]!.name = 'There';
    for (let i = 0; i < 2; i++) {
      await run('sync', { projectId });
      expect([cards[0]!.name, cards[0]!.desc, a1.name]).toEqual(['There', 'Only here', 'Here']);
      expect(links().conflicts.map((c) => c.field)).toEqual(['title']);
    }
  });
});

describe('Miro board links', () => {
  it.each([
    ['https://miro.com/app/board/o9J_kkQxX78=/', 'o9J_kkQxX78='],
    ['  https://www.miro.com/app/board/uXjV-a_b=/?share_link_id=1 ', 'uXjV-a_b='],
    ['<iframe src="https://miro.com/app/live-embed/uXjVabc=/?autoplay=true"></iframe>', 'uXjVabc='],
    ['https://example.test/?x=https://miro.com/app/board/abc=/', undefined],
    ['https://miro.com.example.test/app/board/abc=/', undefined],
    ['http://miro.com/app/board/abc=/', undefined],
    ['', undefined],
  ])('%s', (link, id) => expect(boardId(link)).toBe(id));
});
