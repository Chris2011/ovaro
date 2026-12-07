import { describe, expect, it } from 'vitest';
import { mergeFragment } from '@/formats/mergeFragment';
import { apiJsonToFragment, ovaroJsonToFragment, projectToApiJson } from '@/plugins/builtin/import-export/json/json';
import { createWorkspace } from '@/workspace/schema';

describe('JSON format', () => {
  it('round-trips a project through the API shape', () => {
    const ws = createWorkspace('T');
    const { fragment, projectId } = apiJsonToFragment(
      [
        {
          gid: '1',
          name: 'Plan',
          notes: 'n',
          due_on: '2026-12-31',
          assignee: { name: 'Ada', email: 'ada@example.com' },
          memberships: [{ project: { name: 'Launch' }, section: { name: 'Now' } }],
          tags: [{ name: 'web' }],
          custom_fields: [{ name: 'Points', display_value: '3' }],
        },
        { gid: '2', name: 'Step', parent: { gid: '1' }, completed: true },
      ],
      ws,
      'file',
    );
    expect(fragment.projects![projectId]!.name).toBe('Launch');
    mergeFragment(ws, fragment);
    const { data } = projectToApiJson(ws, projectId);
    expect(data.map((t) => t.name)).toEqual(['Plan', 'Step']);
    expect(data[0]).toMatchObject({
      due_on: '2026-12-31',
      assignee: { name: 'Ada', email: 'ada@example.com' },
      memberships: [{ section: { name: 'Now' } }],
      tags: [{ name: 'web' }],
      custom_fields: [{ name: 'Points', display_value: '3' }],
    });
    expect(data[1]).toMatchObject({ completed: true, parent: { gid: data[0]!.gid } });
  });

  it('imports Ovaro project JSON with new ids and known people', () => {
    const ws = createWorkspace('T', { name: 'Me', email: 'me@example.com' });
    const { fragment } = apiJsonToFragment([{ gid: '1', name: 'A', assignee: { email: 'me@example.com' } }], ws, 'P');
    const again = ovaroJsonToFragment(fragment, ws);
    const oldTask = Object.values(fragment.tasks!)[0]!;
    const newTask = Object.values(again.fragment.tasks!)[0]!;
    expect(newTask.id).not.toBe(oldTask.id);
    expect(newTask.assigneeId).toBe(ws.meId);
    expect(newTask.memberships[0]!.projectId).toBe(again.projectId);
    expect(again.fragment.sections![newTask.memberships[0]!.sectionId]!.taskIds).toEqual([newTask.id]);
  });
});
