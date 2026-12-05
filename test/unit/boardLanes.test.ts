import { describe, expect, it } from 'vitest';
import { lanesOf } from '@/plugins/builtin/view-board/lanes';
import { createTaskEntity, createWorkspace } from '@/workspace/schema';
import type { CustomField, Task } from '@/workspace/types';

describe('board swimlanes', () => {
  const ws = createWorkspace('Test');
  const me = ws.meId;
  const task = (name: string, patch: Partial<Task>) => ({ ...createTaskEntity(name, me), ...patch });
  const field = {
    id: 'f',
    type: 'enum',
    name: 'Prio',
    options: [{ id: 'hi', name: 'High', color: 'red', enabled: true }],
  } as unknown as CustomField;
  ws.customFields.f = field;
  const a = task('a', { assigneeId: me, values: { f: 'hi' } });
  const b = task('b', { values: { f: 'gone' } });
  const columns = [
    { sectionId: 's1', tasks: [a] },
    { sectionId: 's2', tasks: [b] },
  ];

  it('splits every column by assignee, unassigned last', () => {
    const lanes = lanesOf(ws, 'assignee', columns, false);
    expect(lanes.map((l) => l.value)).toEqual([me, null]);
    expect(lanes[0]!.cells.map((c) => c.tasks.map((x) => x.name))).toEqual([['a'], []]);
    expect(lanes[1]!.cells.map((c) => c.tasks.map((x) => x.name))).toEqual([[], ['b']]);
  });

  it('splits by an enum field; an unknown option counts as none; empty lanes can be hidden', () => {
    const lanes = lanesOf(ws, 'field:f', columns, false);
    expect(lanes.map((l) => [l.label, l.cells.flatMap((c) => c.tasks.map((x) => x.name))])).toEqual([
      ['High', ['a']],
      ['', ['b']],
    ]);
    expect(lanesOf(ws, 'field:f', [{ sectionId: 's1', tasks: [a] }], true).map((l) => l.key)).toEqual(['hi']);
  });
});
