// @vitest-environment node
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createConnection, type Link } from '@/plugins/builtin/team-sync/client';
import { relayAllowed } from '../../server/relay';
import { applyChange, changesSince, createRoom } from '../../server/rooms';

describe('sync rooms', () => {
  it('applies a patch only where the value is still the one the device saw', () => {
    const { room, invites } = createRoom('r', { meId: 'u1', users: { u1: { role: 'admin' }, u2: {} }, tasks: { t1: { name: 'A' } } });
    expect(Object.keys(invites)).toEqual(['u1', 'u2']);
    const first = applyChange(room, [{ path: ['tasks', 't1', 'name'], before: 'A', after: 'B' }]);
    expect(first).toMatchObject({ rev: 1, refused: [] });
    // a second device still saw "A": refused, it gets "B" back
    const second = applyChange(room, [{ path: ['tasks', 't1', 'name'], before: 'A', after: 'C' }]);
    expect(second.refused).toEqual([{ path: ['tasks', 't1', 'name'], value: 'B' }]);
    // "who am I" never goes to the server
    expect(applyChange(room, [{ path: ['meId'], before: 'u1', after: 'u2' }]).accepted).toEqual([]);
    expect(changesSince(room, 0)?.map((c) => c.rev)).toEqual([1]);
  });
});

describe('sync relay', () => {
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

describe('sync server over HTTP', () => {
  const port = 18000 + Math.floor(Math.random() * 1000);
  const base = `http://localhost:${port}`;
  const data = mkdtempSync(join(tmpdir(), 'ovaro-sync-'));
  let server: ChildProcess;
  let admin = '';

  beforeAll(async () => {
    server = spawn(process.execPath, ['server/main.ts'], { env: { ...process.env, OVARO_PORT: String(port), OVARO_DATA: data } });
    admin = await new Promise<string>((resolve, reject) => {
      let out = '';
      server.stdout!.on('data', (chunk: Buffer) => {
        out += chunk.toString();
        const token = /admin token[^\n]*\n\s*\n\s*(\S+)/.exec(out)?.[1];
        if (token && out.includes('sync server on')) {
          resolve(token);
        }
      });
      setTimeout(() => reject(new Error(`server did not start: ${out}`)), 10_000);
    });
  });
  afterAll(() => {
    server.kill();
    rmSync(data, { recursive: true, force: true });
  });

  const call = (path: string, token: string, body?: unknown) =>
    fetch(base + path, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });

  it('uploads with the admin token, invites, syncs and streams changes to the other device', async () => {
    expect((await call('/workspaces', 'wrong', { doc: { users: {} } })).status).toBe(401);
    const created = (await (
      await call('/workspaces', admin, { doc: { meId: 'u1', users: { u1: { role: 'admin' }, u2: {} }, tasks: { t1: { name: 'A' } } } })
    ).json()) as { workspaceId: string; invites: Record<string, string> };
    const ws = `/workspaces/${created.workspaceId}`;
    const [ada, bo] = [created.invites.u1!, created.invites.u2!];
    const asBo = (await (await call(ws, bo)).json()) as { doc: { meId: string } };
    expect(asBo.doc.meId).toBe('u2');

    // Bo listens, Ada changes: Bo gets it live
    const events = await fetch(`${base}${ws}/events?token=${bo}&since=0`);
    const reader = events.body!.getReader();
    const result = (await (
      await call(`${ws}/changes`, ada, { patches: [{ path: ['tasks', 't1', 'name'], before: 'A', after: 'B' }] })
    ).json()) as {
      rev: number;
    };
    expect(result.rev).toBe(1);
    let text = '';
    while (!text.includes('"after":"B"')) {
      text += new TextDecoder().decode((await reader.read()).value);
    }
    await reader.cancel();
    expect(text).toContain('"rev":1');
    expect((await call(ws, 'stolen')).status).toBe(401);

    // the relay: only for known tokens, only to allowed hosts – and it says which it was
    const strange = await call('/relay', 'stolen', { url: 'https://acme.atlassian.net/x' });
    expect([strange.status, strange.headers.get('X-Ovaro-Relay-Error')]).toEqual([401, 'token']);
    const inside = await call('/relay', bo, { url: 'http://localhost:1/admin' });
    expect([inside.status, inside.headers.get('X-Ovaro-Relay-Error')]).toEqual([403, 'host']);

    // a webhook: only known tokens listen, anyone with the key signals, and no content is passed on
    const key = 'k'.repeat(40);
    expect((await fetch(`${base}/hooks/${key}/events?token=stolen`)).status).toBe(401);
    expect((await call('/hooks/short', bo, {})).status).toBe(404);
    const signals = (await fetch(`${base}/hooks/${key}/events?token=${bo}`)).body!.getReader();
    const hook = await fetch(`${base}/hooks/${key}`, { method: 'POST', body: JSON.stringify({ issue: { title: 'secret' } }) });
    expect(hook.status).toBe(202);
    let signal = '';
    while (!signal.includes('data:')) {
      signal += new TextDecoder().decode((await signals.read()).value);
    }
    await signals.cancel();
    expect(signal).toContain('data: {}');
    expect(signal).not.toContain('secret');
  });

  /** A small EventSource on fetch (Node has none): enough for the sync client. */
  class FetchSource {
    onmessage: ((e: { data: string }) => void) | null = null;
    onopen: (() => void) | null = null;
    onerror: (() => void) | null = null;
    private abort = new AbortController();
    constructor(url: string) {
      void fetch(url, { signal: this.abort.signal })
        .then(async (res) => {
          this.onopen?.();
          const reader = res.body!.getReader();
          let buffer = '';
          for (;;) {
            const { value, done } = await reader.read();
            if (done) {
              break;
            }
            buffer += new TextDecoder().decode(value);
            const events = buffer.split('\n\n');
            buffer = events.pop() ?? '';
            for (const ev of events) {
              const line = ev.split('\n').find((l) => l.startsWith('data: '));
              if (line) {
                this.onmessage?.({ data: line.slice(6) });
              }
            }
          }
        })
        .catch(() => this.onerror?.());
    }
    addEventListener() {}
    close() {
      this.abort.abort();
    }
  }

  it('two devices: a change on one arrives on the other; a stale change is refused and the server value wins', async () => {
    const created = (await (
      await call('/workspaces', admin, { doc: { meId: 'u1', users: { u1: { role: 'admin' }, u2: {} }, tasks: { t1: { name: 'A' } } } })
    ).json()) as { workspaceId: string; invites: Record<string, string> };
    const device = (token: string) => {
      const doc = { tasks: { t1: { name: 'A' } } } as { tasks: Record<string, { name: string }> };
      const refused: number[] = [];
      const link: Link = { url: base, workspaceId: created.workspaceId, token, rev: 0, pending: [] };
      const conn = createConnection(link, {
        applyRemote: (patches) => patches.forEach((p) => (doc.tasks[p.path[1]!]!.name = p.after as string)),
        save: async () => undefined,
        onRefused: (n) => refused.push(n),
        onState: () => undefined,
        EventSource: FetchSource as unknown as typeof EventSource,
      });
      conn.start(async () => undefined);
      return { doc, refused, conn, link };
    };
    const ada = device(created.invites.u1!);
    const bo = device(created.invites.u2!);
    await new Promise((r) => setTimeout(r, 300));
    ada.doc.tasks.t1!.name = 'B';
    ada.conn.send([{ path: ['tasks', 't1', 'name'], before: 'A', after: 'B' }]);
    await expect.poll(() => bo.doc.tasks.t1!.name).toBe('B');
    // Bo had not seen B yet when he renamed from A: refused, B stays
    bo.conn.send([{ path: ['tasks', 't1', 'name'], before: 'A', after: 'C' }]);
    await expect.poll(() => bo.refused).toEqual([1]);
    expect(bo.doc.tasks.t1!.name).toBe('B');
    expect(bo.link.pending).toEqual([]);
    ada.conn.stop();
    bo.conn.stop();
  });
});
