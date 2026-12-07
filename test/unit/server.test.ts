// @vitest-environment node
import { spawn, type ChildProcess } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMemoryBackend } from '@/backend/memoryBackend';
import { createServerSync } from '@/workspace/serverSync';
import { relayAllowed } from '../../server/relay';
import { allowed, applyChange, assemble, numberTasks, personOf, split, targetOf } from '../../server/workspaceDoc';

describe('workspace documents on the server', () => {
  it('cuts a document into root values and rows and puts it together again', () => {
    const doc = { id: 'w', meId: 'u1', name: 'W', favorites: ['a'], tasks: { t1: { name: 'A' } }, teams: {}, meta: { createdAt: 'x' } };
    const { root, collections } = split(doc);
    expect(root).toEqual({ name: 'W', favorites: ['a'], $collections: ['tasks', 'teams', 'meta'] });
    const rows = Object.entries(collections).flatMap(([collection, records]) =>
      Object.entries(records).map(([id, value]) => ({ collection, id, value })),
    );
    expect(assemble(root, rows)).toEqual({
      name: 'W',
      favorites: ['a'],
      tasks: { t1: { name: 'A' } },
      teams: {},
      meta: { createdAt: 'x' },
    });
    expect(targetOf(root, { path: ['tasks', 't1', 'name'], before: 'A', after: 'B' })).toEqual({
      kind: 'row',
      collection: 'tasks',
      id: 't1',
    });
    expect(targetOf(root, { path: ['favorites'], before: [], after: ['b'] })).toEqual({ kind: 'root', key: 'favorites' });
  });

  it('applies a patch only where the value is still the one the device saw; new tasks get the next number', () => {
    const doc: Record<string, unknown> = { tasks: { t1: { name: 'A', number: 1 } } };
    let n = 1;
    const first = applyChange(doc, [{ path: ['tasks', 't1', 'name'], before: 'A', after: 'B' }], 'member', () => ++n);
    expect(first.refused).toEqual([]);
    // a second device still saw "A": refused, it gets "B" back
    const second = applyChange(doc, [{ path: ['tasks', 't1', 'name'], before: 'A', after: 'C' }], 'member', () => ++n);
    expect(second.refused).toEqual([{ path: ['tasks', 't1', 'name'], value: 'B' }]);
    const created = applyChange(doc, [{ path: ['tasks', 't2'], before: undefined, after: { name: 'New' } }], 'member', () => ++n);
    expect(created.amended).toEqual([{ path: ['tasks', 't2', 'number'], value: 2 }]);
    expect((doc.tasks as Record<string, { number: number }>).t2!.number).toBe(2);
  });

  it('lets only admins change roles and addresses; members may invite; guests change nothing', () => {
    const role = { path: ['users', 'u2', 'role'], before: 'member', after: 'admin' };
    expect(allowed(role, 'admin')).toBe(true);
    expect(allowed(role, 'member')).toBe(false);
    expect(allowed({ path: ['users', 'u2', 'email'], before: 'a@x', after: 'me@x' }, 'member')).toBe(false);
    expect(allowed({ path: ['users', 'u3'], before: undefined, after: { email: 'new@x', role: 'member' } }, 'member')).toBe(true);
    expect(allowed({ path: ['users', 'u3'], before: undefined, after: { email: 'new@x', role: 'admin' } }, 'member')).toBe(false);
    expect(allowed({ path: ['tasks', 't1', 'name'], before: 'A', after: 'B' }, 'guest')).toBe(false);
    expect(allowed({ path: ['tasks', 't1', 'number'], before: 1, after: 9 }, 'admin')).toBe(false);
    expect(allowed({ path: ['meId'], before: 'u1', after: 'u2' }, 'admin')).toBe(false);
  });

  it('finds the person of an address and numbers tasks oldest first', () => {
    expect(personOf({ u1: { email: 'Ann@X.org', role: 'guest' } }, 'ann@x.org')).toEqual({ id: 'u1', role: 'guest' });
    const tasks = { b: { createdAt: '2026-02-01' }, a: { createdAt: '2026-01-01' }, c: { number: 7 } } as Record<
      string,
      { number?: number }
    >;
    expect(numberTasks(tasks, 7)).toBe(9);
    expect([tasks.a!.number, tasks.b!.number]).toEqual([8, 9]);
  });
});

describe('relay', () => {
  it('reaches only https Jira Cloud sites and the hosts the team allows', () => {
    expect(relayAllowed('https://acme.atlassian.net/rest/api/2/myself', [])).toBe(true);
    expect(relayAllowed('https://jira.acme.test/rest', ['jira.acme.test'])).toBe(true);
    for (const bad of [
      'http://acme.atlassian.net/x',
      'https://acme.atlassian.net.evil.test/x',
      'https://user@acme.atlassian.net/x',
      'https://localhost/x',
      'https://169.254.169.254/latest',
      'nonsense',
    ]) {
      expect(relayAllowed(bad, [])).toBe(false);
    }
  });
});

describe('server sync of the open workspace', () => {
  it('sends own changes in order and writes in what the server added (task numbers)', async () => {
    const backend = createMemoryBackend();
    await backend.workspaces.create({ id: 'w1', name: 'W', meId: 'u1', users: { u1: { email: 'me@example.com' } }, tasks: {} } as never);
    const remote: unknown[] = [];
    const sync = createServerSync(backend, 'w1', 0, {
      applyRemote: (p) => remote.push(...p),
      reload: async () => undefined,
      onRefused: () => undefined,
    });
    sync.send([{ path: ['tasks', 't1'], before: undefined, after: { id: 't1', name: 'A' } }]);
    sync.send([{ path: ['meId'], before: 'u1', after: 'u2' }]);
    await sync.flush();
    expect(remote).toEqual([{ path: ['tasks', 't1', 'number'], before: undefined, after: 1 }]);
    expect(((await backend.workspaces.load('w1')).doc as { tasks: Record<string, { name: string }> }).tasks.t1!.name).toBe('A');
  });
});

/**
 * The server over HTTP against a real PostgreSQL: set OVARO_TEST_DATABASE_URL (CI does; locally e.g.
 * `docker compose up -d db` and postgres://ovaro:ovaro@localhost:5432/ovaro). Skipped without it.
 */
const DATABASE_URL = process.env.OVARO_TEST_DATABASE_URL;
describe.skipIf(!DATABASE_URL)('server over HTTP', () => {
  const port = 18000 + Math.floor(Math.random() * 1000);
  const base = `http://localhost:${port}`;
  let server: ChildProcess;

  beforeAll(async () => {
    server = spawn(process.execPath, ['server/main.ts'], {
      env: { ...process.env, OVARO_PORT: String(port), DATABASE_URL, OVARO_DEV_LOGIN: '1', OVARO_STATIC: 'no-such-folder' },
    });
    await new Promise<void>((resolve, reject) => {
      let out = '';
      server.stdout!.on('data', (chunk: Buffer) => {
        out += chunk.toString();
        if (out.includes('Ovaro server on')) {
          resolve();
        }
      });
      server.stderr!.on('data', (chunk: Buffer) => (out += chunk.toString()));
      setTimeout(() => reject(new Error(`server did not start: ${out}`)), 15_000);
    });
  });
  afterAll(() => server.kill());

  /** Signs in with the development sign-in; returns the session cookie. */
  const signIn = async (email: string) => {
    const res = await fetch(`${base}/auth/dev-login`, { method: 'POST', body: JSON.stringify({ email }) });
    expect(res.ok).toBe(true);
    return res.headers.get('set-cookie')!.split(';')[0]!;
  };
  const call = (cookie: string, path: string, method = 'GET', body?: unknown) =>
    fetch(`${base}/api${path}`, {
      method,
      headers: { Cookie: cookie, 'X-Ovaro': '1', 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  it('signs in, stores a workspace, lets an invited person in and streams changes to them', async () => {
    const id = `ws${Date.now()}`;
    const ann = await signIn(`ann-${id}@test.dev`);
    const bob = await signIn(`bob-${id}@test.dev`);
    expect((await fetch(`${base}/api/me`)).status).toBe(401);
    expect((await call(ann, '/me')).ok).toBe(true);
    // changing requests need X-Ovaro: 1
    expect((await fetch(`${base}/api/workspaces`, { method: 'POST', headers: { Cookie: ann } })).status).toBe(403);

    const doc = { id, name: 'Team', meId: 'u1', users: { u1: { id: 'u1', name: 'Ann', email: '', role: 'member' } }, tasks: {} };
    expect((await call(ann, '/workspaces', 'POST', { doc })).status).toBe(201);
    expect((await call(bob, `/workspaces/${id}`)).status).toBe(404);

    // Ann invites Bob by adding him as a person with his address
    const invite = await call(ann, `/workspaces/${id}/changes`, 'POST', {
      patches: [{ path: ['users', 'u2'], after: { id: 'u2', name: 'Bob', email: `bob-${id}@test.dev`, role: 'member' } }],
    });
    expect(((await invite.json()) as { refused: unknown[] }).refused).toEqual([]);
    const forBob = (await (await call(bob, `/workspaces/${id}`)).json()) as { doc: { meId: string }; rev: number; role: string };
    expect(forBob).toMatchObject({ doc: { meId: 'u2' }, role: 'member', rev: 1 });

    // Bob listens; Ann adds a task – it arrives with its number
    const controller = new AbortController();
    const stream = await fetch(`${base}/api/workspaces/${id}/events?since=1`, { headers: { Cookie: bob }, signal: controller.signal });
    const reader = stream.body!.getReader();
    const added = await call(ann, `/workspaces/${id}/changes`, 'POST', {
      patches: [{ path: ['tasks', 't1'], after: { id: 't1', name: 'Hi' } }],
    });
    expect(((await added.json()) as { amended: unknown[] }).amended).toEqual([{ path: ['tasks', 't1', 'number'], value: 1 }]);
    let text = '';
    while (!text.includes('"Hi"')) {
      text += new TextDecoder().decode((await reader.read()).value);
    }
    controller.abort();
    expect(text).toContain('"number":1');

    // Bob may not make himself an admin
    const escalate = await call(bob, `/workspaces/${id}/changes`, 'POST', {
      patches: [{ path: ['users', 'u2', 'role'], before: 'member', after: 'admin' }],
    });
    expect(((await escalate.json()) as { refused: unknown[] }).refused).toHaveLength(1);
    expect((await call(bob, `/workspaces/${id}`, 'DELETE')).status).toBe(403);
    expect((await call(ann, `/workspaces/${id}`, 'DELETE')).ok).toBe(true);
  });
});
