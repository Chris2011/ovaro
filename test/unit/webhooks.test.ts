// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { createNameWait, deliver, listens, payload, sign, validUrl, type Webhook } from '@/plugins/builtin/webhooks/webhooks';
import { createProjectEntity, createSection, createTaskEntity, createWorkspace } from '@/workspace/schema';

const hook: Webhook = { id: 'h', url: 'https://hooks.example.test/x', events: ['task.completed'], secret: '', active: true };

describe('webhooks', () => {
  it('signs like any HMAC-SHA256 receiver checks it', async () => {
    expect(await sign('key', 'The quick brown fox jumps over the lazy dog')).toBe(
      'sha256=f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8',
    );
  });

  it('calls only https (plain http only to this computer), only on its events while on', () => {
    expect(['https://x.test/h', 'http://localhost:8080/h', 'http://127.0.0.1/h'].every(validUrl)).toBe(true);
    expect(['http://x.test/h', 'ftp://x.test', 'javascript:alert(1)', 'nonsense'].some(validUrl)).toBe(false);
    expect([listens(hook, 'task.completed'), listens(hook, 'task.created')]).toEqual([true, false]);
    expect(listens({ ...hook, events: ['*'] }, 'comment.added')).toBe(true);
    expect(listens({ ...hook, active: false }, 'task.completed')).toBe(false);
  });

  it('carries the event with the task by name, and the signature header with a secret', async () => {
    const ws = createWorkspace('Lumen', { name: 'Mia', email: '' });
    const project = createProjectEntity('Website', ws.meId);
    const section = createSection(project.id, 'To do');
    ws.projects[project.id] = project;
    const task = createTaskEntity('Write texts', ws.meId, {
      memberships: [{ projectId: project.id, sectionId: section.id }],
      assigneeId: ws.meId,
    });
    ws.tasks[task.id] = task;
    const body = payload(ws, { type: 'task.completed', taskId: task.id, completed: true }, '2026-12-05T10:00:00.000Z');
    expect(body).toMatchObject({
      event: 'task.completed',
      workspace: { name: 'Lumen' },
      task: { name: 'Write texts', assignee: 'Mia', projects: ['Website'] },
    });

    const sent: { url: string; init: RequestInit }[] = [];
    const fetcher = (async (url: string, init: RequestInit) => {
      sent.push({ url, init });
      return new Response(null, { status: 204 });
    }) as unknown as typeof fetch;
    const text = JSON.stringify(body);
    const ok = await deliver(fetcher, { ...hook, secret: 'key' }, 'task.completed', text, 'now');
    expect(ok).toMatchObject({ status: 204, event: 'task.completed' });
    const headers = sent[0]!.init.headers as Record<string, string>;
    expect(headers['X-Ovaro-Signature']).toBe(await sign('key', text));
    expect(headers['X-Ovaro-Event']).toBe('task.completed');

    const offline = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    expect(await deliver(offline, hook, 'ping', '{}', 'now')).toMatchObject({ error: 'Failed to fetch' });
  });

  it('announces a task created without a name once it has one; a nameless task deleted again never', () => {
    vi.useFakeTimers();
    const names: Record<string, string> = { a: '', b: '' };
    const sent: string[] = [];
    const wait = createNameWait(
      (e) => sent.push(`${e.type}:${'taskId' in e ? names[e.taskId as string] : ''}`),
      (id) => names[id],
      1000,
    );
    wait.handle({ type: 'task.created', taskId: 'a' });
    expect(sent).toEqual([]);
    names.a = 'Call the printer';
    wait.handle({ type: 'task.updated', taskId: 'a', changes: ['name'] });
    expect(sent).toEqual(['task.created:Call the printer', 'task.updated:Call the printer']);
    wait.handle({ type: 'task.created', taskId: 'b' });
    wait.handle({ type: 'task.deleted', taskId: 'b' });
    vi.advanceTimersByTime(2000);
    expect(sent).toHaveLength(2);
    // still nameless after the wait: it goes out anyway
    wait.handle({ type: 'task.created', taskId: 'c' });
    vi.advanceTimersByTime(1000);
    expect(sent).toHaveLength(3);
    wait.stop();
    vi.useRealTimers();
  });
});
