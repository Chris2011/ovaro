// @vitest-environment node
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMemoryBackend } from '@/backend/memoryBackend';
import { createServerSync } from '@/workspace/serverSync';
import { connect } from '../../server/db';
import { deleteUnusedFiles, moveFilesOut } from '../../server/files';
import { relayAllowed } from '../../server/relay';
import { folderStorage } from '../../server/storage';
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
      env: {
        ...process.env,
        OVARO_PORT: String(port),
        DATABASE_URL,
        OVARO_DEV_LOGIN: '1',
        OVARO_STATIC: 'no-such-folder',
        OVARO_FILES_DIR: join(tmpdir(), 'ovaro-test-files'),
        OVARO_GOOGLE_CLIENT_ID: 'test',
        OVARO_GOOGLE_CLIENT_SECRET: 'test',
      },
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

  /** Uploads a file as the app does. */
  const upload = (cookie: string, workspace: string, body: string, type: string, name: string) =>
    fetch(`${base}/api/workspaces/${workspace}/files`, {
      method: 'POST',
      headers: { Cookie: cookie, 'X-Ovaro': '1', 'Content-Type': type, 'X-Ovaro-Name': encodeURIComponent(name) },
      body,
    });
  const person = (n: string, email: string, role = 'member') => ({ id: n, name: n, email, role });

  it('keeps files for the people of the workspace only, sends parts of them and runs none as a page', async () => {
    const id = `files${Date.now()}`;
    const [ann, gus, eve] = await Promise.all(['ann', 'gus', 'eve'].map((n) => signIn(`${n}-${id}@test.dev`)));
    const users = { u1: person('u1', '', 'admin'), u2: person('u2', `gus-${id}@test.dev`, 'guest') };
    expect((await call(ann!, '/workspaces', 'POST', { doc: { id, name: 'F', meId: 'u1', users, tasks: {} } })).status).toBe(201);

    const sent = await upload(ann!, id, '0123456789', 'video/mp4', 'Überblick (1).mp4');
    expect(sent.status).toBe(201);
    const file = (await sent.json()) as { url: string; type: string; size: number };
    expect(file).toMatchObject({ type: 'video/mp4', size: 10 });
    const get = (cookie: string, url = file.url, headers = {}) => fetch(`${base}${url}`, { headers: { Cookie: cookie, ...headers } });

    const whole = await get(ann!);
    expect(await whole.text()).toBe('0123456789');
    expect(whole.headers.get('content-disposition')).toBe("inline; filename*=UTF-8''%C3%9Cberblick%20%281%29.mp4");
    expect((await get(ann!, `${file.url}?download`)).headers.get('content-disposition')).toMatch(/^attachment/);
    const part = await get(ann!, file.url, { Range: 'bytes=2-4' });
    expect([part.status, await part.text(), part.headers.get('content-range')]).toEqual([206, '234', 'bytes 2-4/10']);
    expect(await (await get(ann!, file.url, { Range: 'bytes=-3' })).text()).toBe('789');
    expect((await get(ann!, file.url, { Range: 'bytes=50-' })).status).toBe(416);

    // a guest reads but does not upload; a stranger does neither, also not through a workspace of their own
    expect((await get(gus!)).status).toBe(200);
    expect((await upload(gus!, id, 'x', 'text/plain', 'x.txt')).status).toBe(403);
    expect((await get(eve!)).status).toBe(404);
    expect((await upload(eve!, id, 'x', 'text/plain', 'x.txt')).status).toBe(404);
    const own = { id: `eve${id}`, name: 'E', meId: 'u1', users: { u1: person('u1', '') }, tasks: {} };
    await call(eve!, '/workspaces', 'POST', { doc: { ...own, attachments: { a: { id: 'a', name: 'x', url: file.url } } } });
    expect((await get(eve!, file.url.replace(id, own.id))).status).toBe(404);

    const page = (await (await upload(ann!, id, '<script>alert(1)</script>', 'text/html', 'x.html')).json()) as { url: string };
    const shown = await get(ann!, page.url);
    expect(shown.headers.get('content-disposition')).toMatch(/^attachment/);
    expect(shown.headers.get('content-security-policy')).toContain('sandbox');
  });

  it('writes no file into the database: what comes inside a document or a change goes to the storage', async () => {
    const id = `inline${Date.now()}`;
    const ann = await signIn(`ann-${id}@test.dev`);
    const bob = await signIn(`bob-${id}@test.dev`);
    const url = `data:text/plain;base64,${Buffer.from('hello').toString('base64')}`;
    const attachment = (n: string) => ({ id: n, name: `${n}.txt`, mime: 'text/plain', url, target: { type: 'task', id: 't1' } });
    const users = { u1: person('u1', '', 'admin'), u2: person('u2', `bob-${id}@test.dev`) };
    const doc = { id, name: 'I', meId: 'u1', users, tasks: { t1: { id: 't1' } }, attachments: { a: attachment('a') } };
    expect((await call(ann, '/workspaces', 'POST', { doc })).status).toBe(201);

    const changed = await call(ann, `/workspaces/${id}/changes`, 'POST', {
      patches: [{ path: ['attachments', 'b'], after: attachment('b') }],
    });
    const { amended, refused } = (await changed.json()) as { amended: { path: string[]; value: string }[]; refused: unknown[] };
    expect(refused).toEqual([]);
    expect(amended).toEqual([{ path: ['attachments', 'b', 'url'], value: expect.stringMatching(`^/api/workspaces/${id}/files/`) }]);
    type Doc = { doc: { attachments: Record<string, { url: string }> } };
    const stored = (await (await call(ann, `/workspaces/${id}`)).json()) as Doc;
    for (const a of Object.values(stored.doc.attachments)) {
      expect(await (await fetch(`${base}${a.url}`, { headers: { Cookie: ann } })).text()).toBe('hello');
    }
    expect(JSON.stringify(stored)).not.toContain('data:');

    // a copy of the workspace (a backup brought in again) gets files of its own
    const copy = { ...doc, id: `copy${id}`, attachments: stored.doc.attachments };
    expect((await call(bob, '/workspaces', 'POST', { doc: copy })).status).toBe(201);
    const theirs = (await (await call(bob, `/workspaces/${copy.id}`)).json()) as Doc;
    expect(theirs.doc.attachments.a!.url).toContain(copy.id);
    expect(await (await fetch(`${base}${theirs.doc.attachments.a!.url}`, { headers: { Cookie: bob } })).text()).toBe('hello');
  });

  it('signs the desktop app in through the browser: a code for this computer, good once and only with its secret', async () => {
    const ann = await signIn(`ann-${Date.now()}@test.dev`);
    const verifier = 'v'.repeat(43);
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const go = (path: string, cookie = '') => fetch(`${base}/auth/desktop/${path}`, { headers: { Cookie: cookie }, redirect: 'manual' });
    const to = (r: Response) => r.headers.get('location')!;
    const start = `google?port=50123&challenge=${challenge}`;

    // not signed in in the browser: that first, then back here
    expect(to(await go(start))).toBe(`/auth/login/google?return=${encodeURIComponent(`/auth/desktop/${start}`)}`);
    // only to a port of this computer
    for (const bad of [
      `google?port=80&challenge=${challenge}`,
      'google?port=50123&challenge=x',
      `other?port=50123&challenge=${challenge}`,
    ]) {
      expect(to(await go(bad, ann))).toBe('/login?error=state');
    }
    const code = async () => /^http:\/\/127\.0\.0\.1:50123\/\?code=([\w-]+)$/.exec(to(await go(start, ann)))![1]!;

    const stolen = await code();
    expect(to(await go(`finish?code=${stolen}&verifier=wrong`))).toBe('/login?error=state');
    expect(to(await go(`finish?code=${stolen}&verifier=${verifier}`))).toBe('/login?error=state');

    const good = await code();
    const done = await go(`finish?code=${good}&verifier=${verifier}`);
    expect(to(done)).toBe('/');
    const session = done.headers.get('set-cookie')!.split(';')[0]!;
    expect((await call(session, '/me')).ok).toBe(true);
    expect(to(await go(`finish?code=${good}&verifier=${verifier}`))).toBe('/login?error=state');
  });

  it('moves files written out in the database to the storage, and deletes those unused for a week', async () => {
    const id = `old${Date.now()}`;
    const ann = await signIn(`ann-${id}@test.dev`);
    const users = { u1: person('u1', '', 'admin') };
    const doc = { id, name: 'O', meId: 'u1', users, tasks: { t1: { id: 't1' }, t2: { id: 't2' } } };
    await call(ann, '/workspaces', 'POST', { doc });
    const db = connect(DATABASE_URL!);
    const storage = folderStorage(join(tmpdir(), 'ovaro-test-files'));
    try {
      // as 0.8.0 stored it: the file in the record and in the log of changes
      const old = {
        id: 'a',
        name: 'a.txt',
        url: `data:text/plain;base64,${Buffer.from('old').toString('base64')}`,
        target: { type: 'task', id: 't1' },
      };
      await db.query(`insert into records values ($1, 'attachments', 'a', $2)`, [id, JSON.stringify(old)]);
      await db.query(`insert into changes (workspace_id, rev, patches) values ($1, 101, $2), ($1, 102, '[]')`, [
        id,
        JSON.stringify([{ path: ['attachments', 'a'], after: old }]),
      ]);
      await moveFilesOut(db, storage);
      const load = async () =>
        (await (await call(ann, `/workspaces/${id}`)).json()) as { doc: { attachments: Record<string, { url: string }> } };
      const url = (await load()).doc.attachments.a!.url;
      const get = () => fetch(`${base}${url}`, { headers: { Cookie: ann } });
      expect(await (await get()).text()).toBe('old');
      expect((await db.query('select rev::int from changes where workspace_id = $1', [id])).rows).toEqual([{ rev: 102 }]);

      const unused = async () =>
        (await db.query<{ u: Date | null }>('select unused_since as u from files where workspace_id = $1', [id])).rows.map(
          (r) => r.u !== null,
        );
      await deleteUnusedFiles(db, storage);
      expect(await unused()).toEqual([false]);
      // its task is deleted: the file stays a week, so undo still finds it
      const change = (patch: unknown) => call(ann, `/workspaces/${id}/changes`, 'POST', { patches: [patch] });
      await change({ path: ['tasks', 't1'], before: { id: 't1', number: 1 }, after: undefined });
      await deleteUnusedFiles(db, storage);
      expect(await unused()).toEqual([true]);
      await change({ path: ['tasks', 't1'], after: { id: 't1' } });
      await deleteUnusedFiles(db, storage);
      expect(await unused()).toEqual([false]);
      // the whole workspace is deleted, and the week is over
      await call(ann, `/workspaces/${id}`, 'DELETE');
      await deleteUnusedFiles(db, storage);
      expect(await unused()).toEqual([true]);
      await db.query(`update files set unused_since = now() - interval '8 days' where workspace_id = $1`, [id]);
      await deleteUnusedFiles(db, storage);
      expect(await unused()).toEqual([]);
      await expect(storage.get(url.split('/').at(-1)!)).rejects.toThrow();
    } finally {
      await db.end();
    }
  });
});
