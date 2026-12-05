import { describe, expect, it } from 'vitest';
import { applyProjectTemplate, countTasks, snapshotProject, snapshotTask, taskTemplateSteps } from '@/plugins/builtin/templates/snapshot';
import { createField, createProjectEntity, createSection, createTaskEntity, createWorkspace } from '@/workspace/schema';

function setup() {
  const ws = createWorkspace('Test');
  const field = createField('Points', 'number');
  ws.customFields[field.id] = field;
  ws.tags.t1 = { id: 't1', name: 'Urgent', color: 'red' };
  const project = createProjectEntity('Launch', ws.meId, { startOn: '2026-01-05', dueOn: '2026-01-30', customFieldIds: [field.id] });
  ws.projects[project.id] = project;
  const section = createSection(project.id, 'Plan');
  ws.sections[section.id] = section;
  project.sectionIds.push(section.id);
  const a = createTaskEntity('Brief', ws.meId, {
    dueOn: '2026-01-07',
    values: { [field.id]: 3 },
    tagIds: ['t1'],
    memberships: [{ projectId: project.id, sectionId: section.id }],
  });
  const b = createTaskEntity('Build', ws.meId, {
    startOn: '2026-01-08',
    dueOn: '2026-01-15',
    dependencyIds: [a.id, 'outside'],
    memberships: [{ projectId: project.id, sectionId: section.id }],
  });
  const sub = createTaskEntity('Sketch', ws.meId, { parentId: a.id, dueOn: '2026-01-06' });
  a.subtaskIds.push(sub.id);
  for (const t of [a, b, sub]) {
    ws.tasks[t.id] = t;
  }
  section.taskIds.push(a.id, b.id);
  return { ws, project, section, field, a, b, sub };
}

describe('templates', () => {
  it('snapshots a project with relative dates, subtasks and inner dependencies', () => {
    const { ws, project, a } = setup();
    const data = snapshotProject(ws, project.id, 'start');
    expect(countTasks(data)).toBe(3);
    const [brief, build] = data.sections[0]!.tasks;
    expect(brief!.dueOffset).toBe(2);
    expect(brief!.subtasks[0]!.dueOffset).toBe(1);
    expect(build!.startOffset).toBe(3);
    expect(build!.dependencyKeys).toEqual([a.id]);
    expect(data.project.dueOffset).toBe(25);
  });

  it('applies a project template with new ids and shifted dates', () => {
    const { ws, project, field } = setup();
    const data = snapshotProject(ws, project.id, 'start');
    const before = Object.keys(ws.tasks).length;
    const id = applyProjectTemplate(ws, JSON.parse(JSON.stringify(data)), { name: 'Launch 2', startOn: '2026-03-02' });
    const copy = ws.projects[id]!;
    expect(copy.name).toBe('Launch 2');
    expect(copy.dueOn).toBe('2026-03-27');
    expect(copy.customFieldIds).toEqual([field.id]);
    expect(Object.keys(ws.tasks).length).toBe(before + 3);
    const section = ws.sections[copy.sectionIds[0]!]!;
    const [brief, build] = section.taskIds.map((x) => ws.tasks[x]!);
    expect(brief!.id).not.toBe(project.id);
    expect(brief!.dueOn).toBe('2026-03-04');
    expect(brief!.values[field.id]).toBe(3);
    expect(brief!.memberships).toEqual([{ projectId: id, sectionId: section.id }]);
    expect(build!.dependencyIds).toEqual([brief!.id]);
    const sub = ws.tasks[brief!.subtaskIds[0]!]!;
    expect(sub.parentId).toBe(brief!.id);
    expect(sub.memberships).toEqual([]);
    expect(sub.dueOn).toBe('2026-03-03');
  });

  it('drops fields and tags that no longer exist', () => {
    const { ws, project, field } = setup();
    const data = snapshotProject(ws, project.id, 'start');
    delete ws.customFields[field.id];
    delete ws.tags.t1;
    const id = applyProjectTemplate(ws, data, { name: 'X', startOn: '2026-03-02' });
    const brief = ws.tasks[ws.sections[ws.projects[id]!.sectionIds[0]!]!.taskIds[0]!]!;
    expect(brief.values).toEqual({});
    expect(brief.tagIds).toEqual([]);
    expect(ws.projects[id]!.customFieldIds).toEqual([]);
  });

  it('plans a task template as core commands', () => {
    const { ws, a, field } = setup();
    const data = snapshotTask(ws, a.id, '2026-01-05');
    expect(data.dueOffset).toBe(2);
    expect(data.subtasks).toEqual([{ name: 'Sketch', notes: undefined, assigneeId: undefined, dueOffset: 1 }]);
    const target = createTaskEntity('New', ws.meId, { notes: 'Old' });
    const steps = taskTemplateSteps(ws, { ...data, notes: 'More' }, target, '2026-02-01');
    expect(steps[0]).toEqual({ command: 'task.update', params: { id: target.id, notes: 'Old\n\nMore', dueOn: '2026-02-03' } });
    expect(steps.map((s) => s.command)).toEqual(['task.update', 'task.setField', 'task.addTag', 'task.create']);
    expect(steps[1]!.params).toEqual({ id: target.id, fieldId: field.id, value: 3 });
    expect(steps[3]!.params).toMatchObject({ name: 'Sketch', parentId: target.id, dueOn: '2026-02-02' });
  });
});
