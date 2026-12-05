import { describe, expect, it } from 'vitest';
import { isTrelloBoard, trelloToFragment, type TrelloBoard } from '@/plugins/builtin/format-trello/trello';
import { createWorkspace } from '@/workspace/schema';

const board: TrelloBoard = {
  name: 'Launch board',
  lists: [
    { id: 'l2', name: 'Done', pos: 2 },
    { id: 'l1', name: 'To do', pos: 1 },
  ],
  cards: [
    {
      id: 'c1',
      name: 'Write copy',
      desc: 'Short and clear',
      due: '2026-12-24T12:00:00.000Z',
      idList: 'l1',
      idLabels: ['lb1'],
      idMembers: ['m1'],
      pos: 1,
    },
    { id: 'c2', name: 'Old card', idList: 'l2', closed: true, pos: 1 },
    { id: 'c3', name: 'Lost card', idList: 'missing' },
  ],
  labels: [
    { id: 'lb1', name: 'Marketing', color: 'sky' },
    { id: 'lb2', name: '', color: 'red' },
  ],
  checklists: [
    {
      id: 'cl1',
      idCard: 'c1',
      checkItems: [
        { name: 'Draft', state: 'complete', pos: 1 },
        { name: 'Review', state: 'incomplete', pos: 2 },
      ],
    },
  ],
  members: [{ id: 'm1', fullName: 'Ada Lovelace' }],
};

describe('Trello import', () => {
  it('recognises a board export', () => {
    expect(isTrelloBoard(board)).toBe(true);
    expect(isTrelloBoard({ data: [] })).toBe(false);
  });

  it('turns lists, cards, labels, checklists and members into a project', () => {
    const ws = createWorkspace('T');
    const { fragment, projectId } = trelloToFragment(board, ws);
    const project = fragment.projects![projectId]!;
    expect(project.name).toBe('Launch board');
    expect(project.sectionIds.map((id) => fragment.sections![id]!.name)).toEqual(['To do', 'Done']);

    const tasks = Object.values(fragment.tasks!);
    const by = (n: string) => tasks.find((t) => t.name === n)!;
    expect(tasks.map((t) => t.name).sort()).toEqual(['Draft', 'Old card', 'Review', 'Write copy']);
    const copy = by('Write copy');
    expect(copy.notes).toBe('Short and clear');
    expect(copy.dueOn).toBe('2026-12-24');
    expect(copy.subtaskIds).toEqual([by('Draft').id, by('Review').id]);
    expect(by('Draft').completed).toBe(true);
    expect(by('Review').completed).toBe(false);
    expect(by('Old card').completed).toBe(true);

    const ada = Object.values(fragment.users!)[0]!;
    expect(ada.name).toBe('Ada Lovelace');
    expect(copy.assigneeId).toBe(ada.id);
    const tags = Object.values(fragment.tags!);
    expect(tags.map((t) => [t.name, t.color])).toEqual([
      ['Marketing', 'aqua'],
      ['red', 'red'],
    ]);
    expect(copy.tagIds).toEqual([tags[0]!.id]);
    expect(fragment.sections![project.sectionIds[0]!]!.taskIds).toEqual([copy.id]);
  });
});
