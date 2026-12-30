import { describe, expect, it } from 'vitest';
import { addConflict, resolveBase } from '../../plugins/asana-sync/src/merge';
import {
  applyPull,
  deletedTasks,
  heldByPause,
  localChanges,
  rememberNames,
  removeTasks,
  taskPayload,
  toColor,
  touchedHere,
} from '../../plugins/asana-sync/src/plan';
import { BACKUP_FORMAT, isBackup, readBackup } from '../../plugins/asana-sync/src/restore';
import { addInOrder, forgetProject } from '../../plugins/asana-sync/src/sync';
import { emptyLinks, type AsanaTask, type RemoteProject } from '../../plugins/asana-sync/src/types';
import { formatFor, registerFormat } from '@/formats/formats';
import { mergeFragment } from '@/formats/mergeFragment';
import { createWorkspace } from '@/workspace/schema';

let seq = 0;
const deps = (ws: ReturnType<typeof createWorkspace>) => ({
  newId: () => `id${++seq}`,
  now: () => '2026-12-01T10:00:00.000Z',
  addUser: (u: { name: string; email: string }) => {
    const id = `u${++seq}`;
    ws.users[id] = { id, name: u.name, email: u.email, color: 'blue', capacity: 40, role: 'member' };
    return id;
  },
});

const task = (gid: string, name: string, extra: Partial<AsanaTask> = {}): AsanaTask => ({
  gid,
  name,
  completed: false,
  modified_at: '2026-11-30T10:00:00.000Z',
  memberships: [{ project: { gid: 'P' }, section: { gid: 'S1' } }],
  ...extra,
});

function remote(tasks: AsanaTask[]): RemoteProject {
  return {
    project: { gid: 'P', name: 'ToDos', color: 'dark-green' },
    sections: [
      { gid: 'S1', name: 'Untitled section' },
      { gid: 'S2', name: 'Done' },
    ],
    tasks,
    stories: {
      T1: [
        {
          gid: 'C1',
          text: 'First comment',
          created_at: '2026-11-29T08:00:00.000Z',
          created_by: { gid: 'ME', name: 'Chris', email: 'c@x.de' },
        },
      ],
    },
    me: { gid: 'ME', name: 'Chris', email: 'c@x.de' },
  };
}

const sample = () =>
  remote([
    task('T1', 'ToDo App', {
      num_subtasks: 2,
      assignee: { gid: 'ME', name: 'Chris', email: 'c@x.de' },
      due_on: '2026-12-05',
      tags: [{ gid: 'G1', name: 'web', color: 'light-blue' }],
    }),
    task('T2', 'NAS aufräumen', { completed: true, memberships: [{ project: { gid: 'P' }, section: { gid: 'S2' } }] }),
    task('T3', 'Login', { parent: { gid: 'T1' }, memberships: [], assignee: { gid: 'U9', name: 'Mara', email: 'mara@x.de' } }),
    task('T4', 'Sync', { parent: { gid: 'T1' }, memberships: [] }),
    task('T5', 'Sub-sub', { parent: { gid: 'T3' }, memberships: [] }),
  ]);

describe('Asana sync', () => {
  it('mirrors a project with sections, subtasks on all levels, comments, tags and people', () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    const r = applyPull(ws, links, sample(), deps(ws));
    const project = ws.projects[r.projectId]!;
    expect(project.name).toBe('ToDos');
    expect(project.color).toBe('green');
    expect(project.sectionIds.map((id) => ws.sections[id]!.name)).toEqual(['Untitled section', 'Done']);
    const byName = (n: string) => Object.values(ws.tasks).find((t) => t.name === n)!;
    expect(ws.sections[project.sectionIds[0]!]!.taskIds).toEqual([byName('ToDo App').id]);
    expect(byName('ToDo App').subtaskIds.map((id) => ws.tasks[id]!.name)).toEqual(['Login', 'Sync']);
    expect(byName('Login').subtaskIds.map((id) => ws.tasks[id]!.name)).toEqual(['Sub-sub']);
    expect(byName('NAS aufräumen').completed).toBe(true);
    expect(byName('ToDo App').assigneeId).toBe(ws.meId);
    expect(ws.users[ws.meId]!.name).toBe('Chris');
    expect(ws.users[byName('Login').assigneeId!]!.email).toBe('mara@x.de');
    expect(ws.tags[byName('ToDo App').tagIds[0]!]!.name).toBe('web');
    expect(Object.values(ws.stories).find((s) => s.text === 'First comment')?.target.id).toBe(byName('ToDo App').id);
    expect(r.created).toBe(5);
    // My tasks gets my top-level task
    const mine = Object.values(ws.projects).find((p) => p.kind === 'my-tasks' && p.ownerId === ws.meId)!;
    expect(ws.sections[mine.sectionIds[0]!]!.taskIds).toContain(byName('ToDo App').id);
    // nothing to push right after a pull
    expect(localChanges(ws, links, r.projectId)).toEqual({
      reorder: { sections: false, inSections: [], inParents: [] },
      newSections: [],
      newTasks: [],
      changed: [],
      newComments: [],
      renamed: [],
      meta: {},
      editedComments: [],
    });
  });

  it('a second pull updates in place; local edits newer than Asana are kept for the push', () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    const { projectId } = applyPull(ws, links, sample(), deps(ws));
    const app = Object.values(ws.tasks).find((t) => t.name === 'ToDo App')!;
    const nas = Object.values(ws.tasks).find((t) => t.name === 'NAS aufräumen')!;
    app.name = 'ToDo App (local)';
    app.modifiedAt = '2026-12-01T09:00:00.000Z';
    const next = sample();
    next.tasks[1] = { ...next.tasks[1]!, name: 'NAS aufräumen!', modified_at: '2026-12-01T08:00:00.000Z' };
    const r = applyPull(ws, links, next, deps(ws));
    expect(nas.name).toBe('NAS aufräumen!');
    expect(app.name).toBe('ToDo App (local)');
    expect(r.created).toBe(0);
    expect(localChanges(ws, links, projectId).changed).toEqual([{ id: app.id, keys: ['name'], fields: [] }]);
  });

  it('lists new local tasks parents first and builds Asana payloads', () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    const { projectId } = applyPull(ws, links, sample(), deps(ws));
    const section = ws.sections[ws.projects[projectId]!.sectionIds[0]!]!;
    const nid = 'local1';
    ws.tasks[nid] = {
      ...ws.tasks[section.taskIds[0]!]!,
      id: nid,
      name: 'New here',
      subtaskIds: [],
      parentId: undefined,
      dueOn: '2026-12-24',
      startOn: '2026-12-20',
      memberships: [{ projectId, sectionId: section.id }],
    };
    section.taskIds.push(nid);
    const plan = localChanges(ws, links, projectId);
    expect(plan.newTasks).toEqual([nid]);
    const data = taskPayload(ws, links, ws.tasks[nid]!, projectId);
    expect(data).toMatchObject({ name: 'New here', due_on: '2026-12-24', start_on: '2026-12-20', assignee: 'ME' });
  });

  it('notices a completed task, a renamed project and section; names from old links count as synced', () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    const { projectId } = applyPull(ws, links, sample(), deps(ws));
    const project = ws.projects[projectId]!;
    const app = Object.values(ws.tasks).find((t) => t.name === 'ToDo App')!;
    app.completed = true;
    project.name = 'ToDos 2027';
    ws.sections[project.sectionIds[1]!]!.name = 'Finished';
    const plan = localChanges(ws, links, projectId);
    expect(plan.changed).toEqual([{ id: app.id, keys: ['completed'], fields: [] }]);
    expect(taskPayload(ws, links, app, projectId, ['completed'])).toEqual({ completed: true });
    expect(plan.renamed).toEqual([
      { id: projectId, kind: 'project', name: 'ToDos 2027' },
      { id: project.sectionIds[1], kind: 'section', name: 'Finished' },
    ]);

    // links saved before names were kept: nothing counts as renamed until a name is remembered
    links.names = {};
    expect(localChanges(ws, links, projectId).renamed).toEqual([]);
    expect(rememberNames(ws, links, projectId)).toBe(true);
    project.name = 'Again';
    expect(localChanges(ws, links, projectId).renamed.map((r) => r.name)).toEqual(['Again']);
  });

  it('deletes a deleted task in Asana once and drops the links of its subtasks', () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    applyPull(ws, links, sample(), deps(ws));
    const byName = (n: string) => Object.values(ws.tasks).find((t) => t.name === n)!;
    const [app, login, sync, deep] = ['ToDo App', 'Login', 'Sync', 'Sub-sub'].map(byName);
    for (const t of [app!, login!, sync!, deep!]) {
      delete ws.tasks[t.id];
    }
    const gone = deletedTasks(ws, links, [app!.id]);
    expect(gone.map((g) => g.gid)).toEqual(['T1']);
    expect(gone[0]!.drop.sort()).toEqual([app!.id, login!.id, sync!.id, deep!.id].sort());
    // a task brought back (undo) before the push is not deleted
    ws.tasks[app!.id] = app!;
    expect(deletedTasks(ws, links, [app!.id])).toEqual([]);
    // the sync of the project is off: deletions there wait (subtasks through their top parent)
    const project = Object.values(ws.projects).find((p) => p.source?.app === 'asana')!;
    // never switched on (a restored backup) is off as well; a sync by hand sends them
    expect([heldByPause(ws, links, deep!.id), heldByPause(ws, links, deep!.id, project.id)]).toEqual([true, false]);
    links.auto[project.id] = true;
    expect(heldByPause(ws, links, deep!.id)).toBe(false);
    project.source!.paused = true;
    expect([heldByPause(ws, links, app!.id), heldByPause(ws, links, deep!.id)]).toEqual([true, true]);
  });

  it('removes tasks gone in Asana with their subtasks', () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    applyPull(ws, links, sample(), deps(ws));
    const app = Object.values(ws.tasks).find((t) => t.name === 'ToDo App')!;
    removeTasks(ws, links, [app.id]);
    expect(
      Object.values(ws.tasks)
        .map((t) => t.name)
        .sort(),
    ).toEqual(['NAS aufräumen']);
  });

  it('creates the project fields (premium ones too) even when no task uses them', () => {
    const ws = createWorkspace('Test');
    const r = sample();
    r.fieldSettings = [
      {
        custom_field: {
          gid: 'F1',
          name: 'Priorität',
          resource_subtype: 'enum',
          enum_options: [
            { gid: 'O1', name: 'Hoch', color: 'red' },
            { gid: 'O2', name: 'Niedrig', color: 'green' },
          ],
        },
      },
      { custom_field: { gid: 'F2', name: 'Kosten', resource_subtype: 'number', precision: 2 } },
    ];
    r.tasks[0] = {
      ...r.tasks[0]!,
      custom_fields: [{ gid: 'F1', name: 'Priorität', resource_subtype: 'enum', enum_value: { gid: 'O1', name: 'Hoch' } }],
    };
    const { projectId } = applyPull(ws, emptyLinks(), r, deps(ws));
    const fields = ws.projects[projectId]!.customFieldIds.map((id) => ws.customFields[id]!);
    expect(fields.map((f) => `${f.name}:${f.type}`)).toEqual(['Priorität:enum', 'Kosten:number']);
    expect(fields[0]!.options.map((o) => o.name)).toEqual(['Hoch', 'Niedrig']);
    const app = Object.values(ws.tasks).find((t) => t.name === 'ToDo App')!;
    expect(fields[0]!.options.find((o) => o.id === app.values[fields[0]!.id])?.name).toBe('Hoch');
  });

  it('merges value by value: one side changed wins, both sides changed is a conflict and nothing is overwritten', () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    const { projectId } = applyPull(ws, links, sample(), deps(ws));
    const byName = (n: string) => Object.values(ws.tasks).find((t) => t.name.startsWith(n))!;
    const app = byName('ToDo App');
    // here: name and due date; Asana: due date (differently) and notes
    app.name = 'ToDo App (here)';
    app.dueOn = '2026-12-10';
    const next = sample();
    next.tasks[0] = { ...next.tasks[0]!, due_on: '2026-12-20', notes: 'From Asana', modified_at: '2026-12-01T11:00:00.000Z' };
    const r = applyPull(ws, links, next, deps(ws));
    expect(app.name).toBe('ToDo App (here)');
    expect(app.notes).toBe('From Asana');
    expect(app.dueOn).toBe('2026-12-10');
    expect(r.conflicts).toBe(1);
    expect(links.conflicts[app.id]!.map((c) => [c.key, c.localText, c.remoteText])).toEqual([['dueOn', '2026-12-10', '2026-12-20']]);
    expect(r.changes.map((c) => [c.dir, c.key, c.to])).toEqual([['in', 'notes', 'From Asana']]);
    // the push sends the name, not the date in conflict
    expect(localChanges(ws, links, projectId).changed).toEqual([{ id: app.id, keys: ['name'], fields: [] }]);
    // keeping Ovaro's date: it counts as changed here, so the push sends it
    resolveBase(links, app.id, links.conflicts[app.id]![0]!, 'ovaro');
    expect(links.conflicts[app.id]).toBeUndefined();
    expect(localChanges(ws, links, projectId).changed[0]!.keys).toEqual(['name', 'dueOn']);
  });

  it('keeping a value in Ovaro only leaves both sides alone until it is synced or Asana changes it again', () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    const { projectId } = applyPull(ws, links, sample(), deps(ws));
    const app = Object.values(ws.tasks).find((t) => t.name === 'ToDo App')!;
    const there = (name: string) => {
      const next = sample();
      next.project.name = name;
      next.tasks[0] = { ...next.tasks[0]!, name, modified_at: '2026-12-01T11:00:00.000Z' };
      return applyPull(ws, links, next, deps(ws)).conflicts;
    };
    const sent = () => {
      const plan = localChanges(ws, links, projectId);
      return [plan.changed.length, plan.renamed.length];
    };
    const keep = () => [app.id, projectId].forEach((id) => (links.conflicts[id]![0]!.kept = true));
    app.name = ws.projects[projectId]!.name = 'Mine';
    expect(there('Theirs')).toBe(2);
    keep();
    // no question again, nothing taken, nothing sent – also after another change here
    expect([there('Theirs'), sent()]).toEqual([0, [0, 0]]);
    app.name = ws.projects[projectId]!.name = 'Mine, again';
    expect([there('Theirs'), app.name, ws.projects[projectId]!.name, sent()]).toEqual([0, 'Mine, again', 'Mine, again', [0, 0]]);
    // Asana changes it again: the user is asked again
    expect([there('Theirs 2'), sent()]).toEqual([2, [0, 0]]);
    keep();
    // synced after all: now it goes out
    for (const id of [app.id, projectId]) {
      resolveBase(links, id, links.conflicts[id]![0]!, 'ovaro');
    }
    expect([there('Theirs 2'), sent()]).toEqual([0, [1, 1]]);
    // both the same again: nothing left to keep
    expect([there('Mine, again'), links.conflicts]).toEqual([0, {}]);
  });

  it('an ignored conflict is never asked about again, whatever Asana changes, until both sides agree', () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    const { projectId } = applyPull(ws, links, sample(), deps(ws));
    const app = Object.values(ws.tasks).find((t) => t.name === 'ToDo App')!;
    const there = (name: string) => {
      const next = sample();
      next.tasks[0] = { ...next.tasks[0]!, name, modified_at: '2026-12-01T11:00:00.000Z' };
      return applyPull(ws, links, next, deps(ws)).conflicts;
    };
    app.name = 'Mine';
    expect(there('Theirs')).toBe(1);
    Object.assign(links.conflicts[app.id]![0]!, { kept: true, ignored: true });
    expect([there('Theirs 2'), there('Theirs 3'), app.name]).toEqual([0, 0, 'Mine']);
    expect(links.conflicts[app.id]).toMatchObject([{ remote: 'Theirs 3', kept: true, ignored: true }]);
    expect(localChanges(ws, links, projectId).changed).toEqual([]);
    expect([there('Mine'), links.conflicts]).toEqual([0, {}]);
  });

  it('an order kept in Ovaro only stays, also when Asana gets a new task', () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    const names = (...gids: string[]) => remote(gids.map((g) => task(g, g)));
    const { projectId } = applyPull(ws, links, names('A', 'B', 'C'), deps(ws));
    const section = ws.sections[ws.projects[projectId]!.sectionIds[0]!]!;
    const order = () => section.taskIds.map((id) => ws.tasks[id]!.name).join('');
    section.taskIds.reverse();
    expect(applyPull(ws, links, names('B', 'A', 'C'), deps(ws)).conflicts).toBe(1);
    links.conflicts[`s:${section.id}`]![0]!.kept = true;
    expect([applyPull(ws, links, names('B', 'A', 'C', 'D'), deps(ws)).conflicts, order()]).toEqual([0, 'CBAD']);
    expect(localChanges(ws, links, projectId).reorder.inSections).toEqual([]);
    expect(applyPull(ws, links, names('A', 'B', 'C', 'D'), deps(ws)).conflicts).toBe(1);
  });

  it('sends nothing about a task deleted in Asana that is kept here, nor about its subtasks', () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    const { projectId } = applyPull(ws, links, sample(), deps(ws));
    const app = Object.values(ws.tasks).find((t) => t.name === 'ToDo App')!;
    ws.tasks[app.subtaskIds[0]!]!.name = 'Login (here)';
    app.name = 'Mine';
    expect(localChanges(ws, links, projectId).changed).toHaveLength(2);
    const conflict = { key: 'deletedThere', projectId, name: '', local: null, remote: null };
    const texts = { localText: '', remoteText: '', localAt: '', remoteAt: '' };
    expect(addConflict(links, app.id, { ...conflict, ...texts, kept: true })).toBe(0);
    expect(addConflict(links, app.id, { ...conflict, ...texts })).toBe(0);
    expect(localChanges(ws, links, projectId).changed).toEqual([]);
  });

  it('taking Asana in a conflict lets the next pull bring its value', () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    applyPull(ws, links, sample(), deps(ws));
    const app = Object.values(ws.tasks).find((t) => t.name === 'ToDo App')!;
    app.name = 'Mine';
    const next = sample();
    next.tasks[0] = { ...next.tasks[0]!, name: 'Theirs', modified_at: '2026-12-01T11:00:00.000Z' };
    applyPull(ws, links, next, deps(ws));
    expect(app.name).toBe('Mine');
    resolveBase(links, app.id, links.conflicts[app.id]![0]!, 'asana');
    applyPull(ws, links, next, deps(ws));
    expect(app.name).toBe('Theirs');
    expect(links.conflicts[app.id]).toBeUndefined();
  });

  it('does not bring back what was deleted here, nor create it twice', () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    applyPull(ws, links, sample(), deps(ws));
    const count = Object.keys(ws.tasks).length;
    const nas = Object.values(ws.tasks).find((t) => t.name === 'NAS aufräumen')!;
    for (const s of Object.values(ws.sections)) {
      s.taskIds = s.taskIds.filter((id) => id !== nas.id);
    }
    delete ws.tasks[nas.id];
    const r = applyPull(ws, links, sample(), deps(ws));
    expect(r.created).toBe(0);
    expect(Object.keys(ws.tasks)).toHaveLength(count - 1);
    // a second pull of the same project creates nothing new either
    expect(applyPull(ws, links, sample(), deps(ws)).created).toBe(0);
  });

  it('a section deleted in Asana goes here when empty; a task moved here stays where it is', () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    const { projectId } = applyPull(ws, links, sample(), deps(ws));
    const project = ws.projects[projectId]!;
    const [first, done] = project.sectionIds;
    const app = Object.values(ws.tasks).find((t) => t.name === 'ToDo App')!;
    // moved here from the first section to Done
    ws.sections[first!]!.taskIds = [];
    ws.sections[done!]!.taskIds.push(app.id);
    app.memberships = [{ projectId, sectionId: done! }];
    const next = sample();
    next.tasks = next.tasks.filter((t) => t.gid !== 'T2');
    next.sections = [{ gid: 'S1', name: 'Untitled section' }];
    applyPull(ws, links, next, deps(ws));
    expect(app.memberships[0]!.sectionId).toBe(done);
    expect(localChanges(ws, links, projectId).changed.find((c) => c.id === app.id)?.keys).toEqual(['section']);
  });

  it('a task gone in Asana but changed here is kept for the user to decide', () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    const { projectId } = applyPull(ws, links, sample(), deps(ws));
    const nas = Object.values(ws.tasks).find((t) => t.name === 'NAS aufräumen')!;
    expect(touchedHere(ws, links, nas.id, projectId)).toBe(false);
    nas.notes = 'still needed';
    expect(touchedHere(ws, links, nas.id, projectId)).toBe(true);
  });

  it('brings dependencies over and sends one added here', () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    const r = sample();
    r.tasks[1] = { ...r.tasks[1]!, dependencies: [{ gid: 'T1' }, { gid: 'ELSEWHERE' }] };
    const { projectId } = applyPull(ws, links, r, deps(ws));
    const byName = (n: string) => Object.values(ws.tasks).find((t) => t.name === n)!;
    expect(byName('NAS aufräumen').dependencyIds).toEqual([byName('ToDo App').id]);
    // the unknown task stays unknown and does not look removed
    expect(localChanges(ws, links, projectId).changed).toEqual([]);
    byName('ToDo App').dependencyIds.push(byName('Login').id);
    expect(localChanges(ws, links, projectId).changed).toEqual([{ id: byName('ToDo App').id, keys: ['dependencies'], fields: [] }]);
  });

  it('merges the project colour and description, and comments edited on one side', () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    const { projectId } = applyPull(ws, links, sample(), deps(ws));
    const project = ws.projects[projectId]!;
    const comment = Object.values(ws.stories).find((s) => s.text === 'First comment')!;
    project.description = 'Our plan';
    comment.text = 'First comment, edited';
    expect(localChanges(ws, links, projectId).meta).toEqual({ notes: 'Our plan' });
    expect(localChanges(ws, links, projectId).editedComments).toEqual([comment.id]);
    // Asana changed the colour only: it comes here, the description here stays
    const next = sample();
    next.project = { ...next.project, color: 'dark-red' };
    applyPull(ws, links, next, deps(ws));
    expect(project.color).toBe('red');
    expect(project.description).toBe('Our plan');
    expect(comment.text).toBe('First comment, edited');
  });

  it('merges the order of tasks: only a reorder here is sent, one in Asana comes here', () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    const r = sample();
    r.tasks.splice(1, 0, task('T6', 'Second', { memberships: [{ project: { gid: 'P' }, section: { gid: 'S1' } }] }));
    const { projectId } = applyPull(ws, links, r, deps(ws));
    const section = ws.sections[ws.projects[projectId]!.sectionIds[0]!]!;
    const names = () => section.taskIds.map((id) => ws.tasks[id]!.name);
    expect(names()).toEqual(['ToDo App', 'Second']);
    // reordered here: Asana's unchanged order does not undo it, and the push knows
    section.taskIds.reverse();
    applyPull(ws, links, r, deps(ws));
    expect(names()).toEqual(['Second', 'ToDo App']);
    expect(localChanges(ws, links, projectId).reorder.inSections).toEqual([section.id]);
    // after the base caught up, a reorder in Asana comes here
    links.order[`s:${section.id}`] = ['T6', 'T1'];
    const flipped = sample();
    flipped.tasks.splice(0, 0, task('T6', 'Second', { memberships: [{ project: { gid: 'P' }, section: { gid: 'S1' } }] }));
    flipped.tasks = [flipped.tasks[1]!, flipped.tasks[0]!, ...flipped.tasks.slice(2)];
    applyPull(ws, links, flipped, deps(ws));
    expect(names()).toEqual(['ToDo App', 'Second']);
  });

  it("brings Asana's attachments as links and drops those deleted there", () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    const r = sample();
    r.attachments = { T1: [{ gid: 'A1', name: 'brief.pdf', permanent_url: 'https://app.asana.com/app/asana/-/get_asset?asset_id=A1' }] };
    applyPull(ws, links, r, deps(ws));
    const [a] = Object.values(ws.attachments);
    expect(a).toMatchObject({ name: 'brief.pdf', mime: 'text/uri-list' });
    expect(links.attachments[a!.id]).toBe('A1');
    applyPull(ws, links, r, deps(ws));
    expect(Object.keys(ws.attachments)).toHaveLength(1);
    r.attachments = { T1: [] };
    applyPull(ws, links, r, deps(ws));
    expect(Object.keys(ws.attachments)).toHaveLength(0);
  });

  it('keeps subtasks reordered here and knows to send that', () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    const { projectId } = applyPull(ws, links, sample(), deps(ws));
    const app = Object.values(ws.tasks).find((t) => t.name === 'ToDo App')!;
    app.subtaskIds.reverse();
    applyPull(ws, links, sample(), deps(ws));
    expect(app.subtaskIds.map((id) => ws.tasks[id]!.name)).toEqual(['Sync', 'Login']);
    expect(localChanges(ws, links, projectId).reorder.inParents).toEqual([app.id]);
  });

  it('likes and followers: taken over once, a change here is sent', () => {
    const ws = createWorkspace('Test');
    const links = emptyLinks();
    const r = sample();
    r.tasks[1] = { ...r.tasks[1]!, liked: true, followers: [{ gid: 'U9', name: 'Mara', email: 'mara@x.de' }] };
    const { projectId } = applyPull(ws, links, r, deps(ws));
    const nas = Object.values(ws.tasks).find((t) => t.name === 'NAS aufräumen')!;
    expect(nas.likes).toContain(ws.meId);
    expect(nas.followerIds.map((id) => ws.users[id]!.email)).toContain('mara@x.de');
    // pulling again changes nothing and leaves nothing to send
    applyPull(ws, links, r, deps(ws));
    expect(localChanges(ws, links, projectId).changed).toEqual([]);
    nas.likes = [];
    expect(localChanges(ws, links, projectId).changed).toEqual([{ id: nas.id, keys: ['liked'], fields: [] }]);
    expect(taskPayload(ws, links, nas, projectId, ['liked'])).toEqual({ liked: false });
  });

  it("stars Asana's favourites in Asana's order and leaves Ovaro's own where they are", () => {
    const favorites = ['own', 'b'];
    expect(addInOrder(favorites, ['a', 'b', 'c'])).toBe(2);
    expect(favorites).toEqual(['own', 'a', 'b', 'c']);
    const empty: string[] = [];
    addInOrder(empty, ['x', 'y', 'z']);
    expect(empty).toEqual(['x', 'y', 'z']);
  });

  it('forgets a project deleted here: its links, those of its sections and tasks – the rest stays', () => {
    const links = emptyLinks();
    Object.assign(links.projects, { P: '1', Q: '2' });
    Object.assign(links.sections, { S: '10', T: '20' });
    Object.assign(links.tasks, { a: '100', b: '200' });
    Object.assign(links.order, { 'p:P': ['10'], 's:S': ['100'], 's:T': ['200'] });
    links.removed.P = { original: false, taskIds: ['a'], sectionIds: ['S'] };
    forgetProject(links, 'P');
    expect(links.projects).toEqual({ Q: '2' });
    expect(links.sections).toEqual({ T: '20' });
    expect(links.tasks).toEqual({ b: '200' });
    expect(links.order).toEqual({ 's:T': ['200'] });
    expect(links.removed).toEqual({});
  });

  it('maps Asana colours', () => {
    expect(toColor('dark-blue')).toBe('blue');
    expect(toColor('light-warm-gray')).toBe('cool-gray');
    expect(toColor(null)).toBe('none');
  });
});

describe('Asana backup', () => {
  const file = (data: unknown) => ({
    name: 'asana-backup-Team-2026-12-02.json',
    type: '',
    data: new TextEncoder().encode(JSON.stringify(data, null, 2)).buffer,
  });
  const backup = () => {
    const { me, ...project } = sample();
    const second = {
      ...project,
      project: { gid: 'P2', name: 'Second' },
      sections: [{ gid: 'S9', name: 'Untitled section' }],
      tasks: [task('T9', 'Other', { memberships: [{ project: { gid: 'P2' }, section: { gid: 'S9' } }] })],
      stories: {},
    };
    return { app: 'asana', format: BACKUP_FORMAT, version: 2, user: me, projects: [project, second] };
  };

  it('knows its file by the content and reads every project as new ones, with subtasks, comments and people', () => {
    expect(isBackup(file(backup()))).toBe(true);
    expect(isBackup(file({ data: [] }))).toBe(false);
    const ws = createWorkspace('Test');
    const before = JSON.stringify(ws);
    const { result, links } = readBackup({ ...backup(), exportedAt: '2026-12-02T09:51:00.000Z' }, ws);
    expect(JSON.stringify(ws)).toBe(before);
    if (result.kind !== 'fragment') {
      throw new Error('fragment expected');
    }
    mergeFragment(ws, result.fragment);
    const names = Object.values(ws.projects)
      .filter((p) => p.kind !== 'my-tasks')
      .map((p) => p.name);
    expect(names).toEqual(expect.arrayContaining(['ToDos', 'Second']));
    const tasks = Object.values(ws.tasks);
    expect(tasks.map((t) => t.name)).toEqual(expect.arrayContaining(['ToDo App', 'Login', 'Sub-sub', 'Other']));
    const app = tasks.find((t) => t.name === 'ToDo App')!;
    expect(app.assigneeId).toBe(ws.meId);
    expect(app.subtaskIds).toHaveLength(2);
    expect(Object.values(ws.stories).some((s) => s.target.id === app.id && s.text === 'First comment')).toBe(true);
    expect(Object.values(ws.users).some((u) => u.email === 'mara@x.de')).toBe(true);
    expect(result.projectId).toBe(Object.values(ws.projects).find((p) => p.name === 'ToDos')!.id);
    // still connected with Asana, as at the time of the backup: nothing to send, so a sync only brings what changed since
    const projectId = result.projectId!;
    expect(ws.projects[projectId]!.source).toMatchObject({ app: 'asana', id: 'P' });
    expect(ws.projects[projectId]!.source?.paused).toBeUndefined();
    expect(links.projects[projectId]).toBe('P');
    expect(links.tasks[app.id]).toBe('T1');
    expect(links.syncedAt[projectId]).toBe('2026-12-02T09:51:00.000Z');
    expect(localChanges(ws, links, projectId)).toEqual({
      reorder: { sections: false, inSections: [], inParents: [] },
      newSections: [],
      newTasks: [],
      changed: [],
      newComments: [],
      renamed: [],
      meta: {},
      editedComments: [],
    });
  });

  it('brings a project already connected here as a copy with its sync off', () => {
    const ws = createWorkspace('Test');
    const { result, links } = readBackup(backup(), ws, new Set(['P']));
    mergeFragment(ws, result.fragment);
    const copy = Object.values(ws.projects).find((p) => p.name === 'ToDos')!;
    expect(copy.source?.paused).toBe(true);
    expect(Object.values(links.projects)).toEqual(['P2']);
  });

  it('is read by its own format, not by the JSON format that shares the extension', async () => {
    const json = registerFormat({
      id: 'json',
      name: 'JSON',
      extensions: ['json'],
      scopes: [],
      read: async () => ({ kind: 'fragment', fragment: {} }),
    });
    const own = registerFormat({
      id: 'asana-backup',
      name: 'Asana',
      extensions: ['json'],
      scopes: [],
      sniff: isBackup,
      read: async () => ({ kind: 'fragment', fragment: {} }),
    });
    expect(formatFor('a.json', '', file(backup()))?.id).toBe('asana-backup');
    expect(formatFor('a.json', '', file({ data: [] }))?.id).toBe('json');
    json.dispose();
    own.dispose();
  });
});
