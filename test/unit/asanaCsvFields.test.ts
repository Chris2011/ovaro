import { describe, expect, it } from 'vitest';
import { applyCsvFields, guessType } from '../../plugins/asana-sync/src/csvFields';
import { applyPull } from '../../plugins/asana-sync/src/plan';
import { emptyLinks, type RemoteProject } from '../../plugins/asana-sync/src/types';
import { parseCsv } from '@/shared/csv';
import { createWorkspace } from '@/workspace/schema';

let seq = 0;
const newId = () => `c${++seq}`;
const t = (gid: string, name: string, parent?: string) => ({
  gid,
  name,
  completed: false,
  modified_at: '2026-11-30T10:00:00.000Z',
  memberships: parent ? [] : [{ project: { gid: 'P' }, section: { gid: 'S1' } }],
  ...(parent ? { parent: { gid: parent } } : {}),
});
const remote = (gid: string, name: string, prefix: string): RemoteProject => ({
  project: { gid, name, color: 'dark-green' },
  sections: [{ gid: `${prefix}S1`, name: 'Untitled section' }],
  tasks: [t(`${prefix}1`, 'ToDo App'), t(`${prefix}2`, 'NAS'), t(`${prefix}3`, 'Drive'), t(`${prefix}4`, 'Login', `${prefix}1`)],
  stories: {},
  me: { gid: 'ME', name: 'Chris' },
});
const CSV = [
  'Task ID,Created At,Name,Section/Column,Tags,Notes,Parent task,Priorität,Aufwand,Link,Priorität',
  'T1,2026-01-01,ToDo App,Untitled section,Privat,,,Hoch,2.5,https://a.example,Mittel',
  'T2,2026-01-01,NAS,Untitled section,,,,Hoch,1,https://b.example,',
  'T3,2026-01-01,Drive,Untitled section,,,,Niedrig,,https://c.example,',
  'T4,2026-01-01,Login,,,,ToDo App,,3,,Hoch',
  'X9,2026-01-01,Elsewhere,,,,,Hoch,1,,',
].join('\n');
const deps = { newId, now: () => '2026-12-02T10:00:00.000Z', addUser: () => newId() };

describe('Asana CSV field values', () => {
  it('guesses the field type from the values', () => {
    expect(guessType(['1', '2,5', ''])).toBe('number');
    expect(guessType(['2026-01-02', ''])).toBe('date');
    expect(guessType(['Hoch', 'Hoch', 'Niedrig', 'Hoch'])).toBe('enum');
    expect(guessType(['a long note', 'another note', 'third'])).toBe('text');
  });

  it('creates library fields, sets the values by Task ID (same-named columns as one field) and a later pull keeps them', () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    const premium = remote('P', 'ToDos - Premium', 'T');
    const { projectId } = applyPull(ws, links, premium, deps);
    expect(applyCsvFields(ws, links, parseCsv(CSV), newId)).toEqual({ fields: 3, values: 10, matched: 4, unmatched: 1 });

    const project = ws.projects[projectId]!;
    const field = (name: string) => project.customFieldIds.map((id) => ws.customFields[id]!).find((f) => f.name === name)!;
    expect([field('Priorität').type, field('Aufwand').type, field('Link').type]).toEqual(['enum', 'number', 'text']);
    expect(field('Priorität').scope).toBe('library');
    expect(field('Aufwand').precision).toBe(1);
    const byName = (n: string) => Object.values(ws.tasks).find((x) => x.name === n)!;
    const option = (name: string, id: unknown) => field(name).options.find((o) => o.id === id)?.name;
    // the first filled "Priorität" cell wins; Login has only the second
    expect(option('Priorität', byName('ToDo App').values[field('Priorität').id])).toBe('Hoch');
    expect(option('Priorität', byName('Login').values[field('Priorität').id])).toBe('Hoch');
    expect(byName('ToDo App').values).toMatchObject({ [field('Aufwand').id]: 2.5, [field('Link').id]: 'https://a.example' });

    // importing again reuses the fields; pulling again keeps the values
    expect(applyCsvFields(ws, links, parseCsv(CSV), newId).fields).toBe(0);
    applyPull(ws, links, premium, deps);
    expect(byName('ToDo App').values[field('Aufwand').id]).toBe(2.5);
  });

  it('matches by task and parent name in a copy of the project, only the chosen columns', () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    applyPull(ws, links, remote('P', 'ToDos - Premium', 'T'), deps);
    applyCsvFields(ws, links, parseCsv(CSV), newId);
    // the copy has "Login" as a top-level task instead of a subtask: it is still found by its name
    const backup = remote('Q', 'ToDos Backup', 'C');
    const copy = applyPull(ws, links, { ...backup, tasks: [...backup.tasks.slice(0, 3), t('C4', 'Login')] }, deps).projectId;

    const r = applyCsvFields(ws, links, parseCsv(CSV), newId, { projectId: copy, columns: ['Priorität', 'Aufwand'] });
    expect(r).toEqual({ fields: 0, values: 7, matched: 4, unmatched: 1 });
    const fields = ws.projects[copy]!.customFieldIds.map((id) => ws.customFields[id]!);
    expect(fields.map((f) => f.name)).toEqual(['Priorität', 'Aufwand']);
    const login = ws.tasks[Object.keys(links.tasks).find((id) => links.tasks[id] === 'C4')!]!;
    expect(login.values[fields[1]!.id]).toBe(3);
  });

  it('refuses a file without a Task ID column', () => {
    expect(() => applyCsvFields(createWorkspace('T'), emptyLinks(), parseCsv('Name,Prio\nA,1'), newId)).toThrow(/Task ID/);
  });
});
