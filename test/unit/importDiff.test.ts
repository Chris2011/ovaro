import { describe, expect, it } from 'vitest';
import { applyImport, diffWorkspaces, exportProject, readOvaroFile } from '@/formats/diff';
import { createDemoWorkspace } from '../fixtures/demoWorkspace';

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

describe('import with comparison', () => {
  it('finds new, changed (completed), only-here and same tasks per project', () => {
    const here = createDemoWorkspace('Here', '2026-12-01');
    const file = clone(here);
    const project = Object.values(file.projects).find((p) => p.name === 'Website Relaunch')!;
    const byName = (ws: typeof here, n: string) => Object.values(ws.tasks).find((t) => t.name === n)!;
    byName(file, 'Visual design').completed = true;
    byName(file, 'Write page copy').name = 'Write page copy v2';
    // deleted in the file
    const gone = byName(file, 'Launch');
    file.sections[gone.memberships[0]!.sectionId]!.taskIds = file.sections[gone.memberships[0]!.sectionId]!.taskIds.filter(
      (id) => id !== gone.id,
    );
    delete file.tasks[gone.id];
    // new in the file
    const section = project.sectionIds[0]!;
    file.tasks.n1 = {
      ...clone(byName(file, 'Visual design')),
      id: 'n1',
      name: 'Brand new',
      subtaskIds: [],
      completed: false,
      memberships: [{ projectId: project.id, sectionId: section }],
    };
    file.sections[section]!.taskIds.push('n1');

    const diff = diffWorkspaces(here, file, [project.id]);
    const p = diff.projects[0]!;
    const kind = (n: string) => p.tasks.find((t) => t.name === n)?.kind;
    expect(kind('Brand new')).toBe('new');
    expect(p.tasks.find((t) => t.name === 'Visual design')).toMatchObject({
      kind: 'changed',
      completion: 'checked',
      fields: ['completed'],
    });
    expect(kind('Write page copy v2')).toBe('changed');
    expect(kind('Launch')).toBe('onlyHere');
    expect(kind('Kick-off meeting')).toBe('same');
    expect(p.counts).toMatchObject({ new: 1, changed: 2, onlyHere: 1 });
  });

  it('applies the chosen parts: new task in its section, completion, deletion', () => {
    const here = createDemoWorkspace('Here', '2026-12-01');
    const file = clone(here);
    const project = Object.values(file.projects).find((p) => p.name === 'Website Relaunch')!;
    const byName = (ws: typeof here, n: string) => Object.values(ws.tasks).find((t) => t.name === n)!;
    byName(file, 'Visual design').completed = true;
    const section = project.sectionIds[1]!;
    file.tasks.n1 = {
      ...clone(byName(file, 'Visual design')),
      id: 'n1',
      name: 'Brand new',
      subtaskIds: [],
      memberships: [{ projectId: project.id, sectionId: section }],
    };
    file.sections[section]!.taskIds.splice(1, 0, 'n1');
    const launch = byName(here, 'Launch').id;
    const r = applyImport(here, file, { take: ['n1', byName(here, 'Visual design').id], remove: [launch], projects: [] });
    expect(r).toEqual({ taken: 2, removed: 1 });
    expect(here.sections[section]!.taskIds[1]).toBe('n1');
    expect(byName(here, 'Visual design').completed).toBe(true);
    expect(here.tasks[launch]).toBeUndefined();
  });

  it('exports one project and brings it into another workspace as new', () => {
    const source = createDemoWorkspace('Source', '2026-12-01');
    const project = Object.values(source.projects).find((p) => p.name === 'Website Relaunch')!;
    const file = exportProject(source, project.id);
    const { incoming, projectIds } = readOvaroFile(clone(file));
    expect(projectIds).toEqual([project.id]);
    const target = createDemoWorkspace('Target', '2026-12-01');
    Object.values(target.projects)
      .filter((p) => p.name === 'Website Relaunch')
      .forEach((p) => delete target.projects[p.id]);
    const diff = diffWorkspaces(target, incoming, projectIds);
    expect(diff.projects[0]!.kind).toBe('new');
    const all = diff.projects[0]!.tasks.map((t) => t.id);
    applyImport(target, incoming, { take: all, remove: [], projects: [project.id] });
    const wire = Object.values(target.tasks).find(
      (t) => t.name === 'Wireframes for all pages' && t.memberships[0]?.projectId === project.id,
    )!;
    expect(wire.subtaskIds.map((id) => target.tasks[id]!.name)).toEqual(['Home', 'Pricing', 'Help center', 'Sign-up']);
    expect(target.projects[project.id]!.sectionIds.map((id) => target.sections[id]!.name)).toEqual([
      'Backlog',
      'To do',
      'In progress',
      'Review',
      'Done',
    ]);
  });
});
