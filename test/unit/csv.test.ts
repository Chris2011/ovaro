import { describe, expect, it } from 'vitest';
import { attachToProject, buildFragment, guessMapping, parseDate, projectRows } from '@/plugins/builtin/import-export/csv/csv';
import { detectDelimiter, parseCsv, toCsv } from '@/shared/csv';
import { mergeFragment } from '@/formats/mergeFragment';
import { createWorkspace } from '@/workspace/schema';

describe('CSV parser', () => {
  it('handles quotes, doubled quotes, delimiters and line breaks inside fields', () => {
    const text = 'Name,Notes\r\n"Buy milk, eggs","Say ""hi""\nsecond line"\nPlain,\n';
    expect(parseCsv(text)).toEqual([
      ['Name', 'Notes'],
      ['Buy milk, eggs', 'Say "hi"\nsecond line'],
      ['Plain', ''],
    ]);
  });

  it('detects ; and tab, drops a BOM and skips empty rows', () => {
    expect(detectDelimiter('a;b;"c,d"\n1;2;3')).toBe(';');
    expect(detectDelimiter('a\tb')).toBe('\t');
    expect(detectDelimiter('single')).toBe(',');
    expect(parseCsv('﻿Name;Due\n\nA;31.12.2026\n')).toEqual([
      ['Name', 'Due'],
      ['A', '31.12.2026'],
    ]);
  });

  it('writes what it reads', () => {
    const rows = [
      ['a', 'b, c', 'say "x"'],
      ['line\nbreak', ' padded', ''],
    ];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });
});

describe('date detection', () => {
  it('reads ISO, US and German dates', () => {
    expect(parseDate('2026-12-31')).toBe('2026-12-31');
    expect(parseDate('2026-12-31T10:00:00.000Z')).toBe('2026-12-31');
    expect(parseDate('12/31/2026')).toBe('2026-12-31');
    expect(parseDate('1/2/2026')).toBe('2026-01-02');
    expect(parseDate('31.12.2026')).toBe('2026-12-31');
    expect(parseDate('2.1.2026')).toBe('2026-01-02');
  });

  it('rejects text and impossible dates', () => {
    expect(parseDate('soon')).toBeUndefined();
    expect(parseDate('31/12/2026')).toBeUndefined();
    expect(parseDate('2026-02-30')).toBeUndefined();
    expect(parseDate('')).toBeUndefined();
  });
});

describe('CSV import', () => {
  const csv = [
    'Name,Section/Column,Assignee,Assignee Email,Due Date,Tags,Completed,Parent task,Blocked By,Points,Priority',
    'Design,Doing,Ada Lovelace,ada@example.com,12/31/2026,"ui, web",false,,,3,High',
    'Sketch,,,,,,true,Design,,,',
    'Build,Doing,Me,,2027-01-15,web,,,"Design",5.5,High',
    'Ship,,Grace,,,,,,,,Low',
  ].join('\n');

  it('guesses the mapping from the header', () => {
    const ws = createWorkspace('T');
    const [header] = parseCsv(csv);
    expect(guessMapping(header!, ws).map((m) => m.target)).toEqual([
      'name',
      'section',
      'assignee',
      'assignee',
      'due',
      'tags',
      'completed',
      'parent',
      'dependencies',
      'field',
      'field',
    ]);
  });

  it('builds a new project with sections, people, tags, subtasks, dependencies and typed fields', () => {
    const ws = createWorkspace('T');
    const [header, ...rows] = parseCsv(csv);
    const { fragment, projectId } = buildFragment(ws, header!, rows, guessMapping(header!, ws), { projectName: 'Imported' });
    const project = fragment.projects![projectId]!;
    expect(project.name).toBe('Imported');
    expect(project.sectionIds.map((id) => fragment.sections![id]!.name)).toEqual(['Doing', 'sections.untitled']);

    const tasks = Object.values(fragment.tasks!);
    const by = (n: string) => tasks.find((t) => t.name === n)!;
    expect(tasks).toHaveLength(4);
    expect(by('Design').dueOn).toBe('2026-12-31');
    expect(by('Build').dueOn).toBe('2027-01-15');
    expect(by('Sketch').parentId).toBe(by('Design').id);
    expect(by('Sketch').memberships).toEqual([]);
    expect(by('Sketch').completed).toBe(true);
    expect(by('Design').subtaskIds).toEqual([by('Sketch').id]);
    expect(by('Build').dependencyIds).toEqual([by('Design').id]);
    expect(by('Build').assigneeId).toBe(ws.meId);

    expect(Object.values(fragment.users!).map((u) => [u.name, u.email])).toEqual([
      ['Ada Lovelace', 'ada@example.com'],
      ['Grace', ''],
    ]);
    expect(Object.values(fragment.tags!).map((t) => t.name)).toEqual(['ui', 'web']);

    const fields = Object.values(fragment.customFields!);
    expect(fields.map((fl) => [fl.name, fl.type, fl.precision])).toEqual([
      ['Points', 'number', 1],
      ['Priority', 'enum', 0],
    ]);
    expect(by('Build').values[fields[0]!.id]).toBe(5.5);
    const high = fields[1]!.options.find((o) => o.name === 'High')!;
    expect(by('Design').values[fields[1]!.id]).toBe(high.id);
    expect(project.customFieldIds).toEqual(fields.map((fl) => fl.id));
  });

  it('adds rows to an existing project and round-trips the export', () => {
    const ws = createWorkspace('T');
    const [header, ...rows] = parseCsv(csv);
    const first = buildFragment(ws, header!, rows, guessMapping(header!, ws), { projectName: 'P' });
    mergeFragment(ws, first.fragment);

    const exported = projectRows(ws, first.projectId);
    expect(exported[0]!.slice(0, 3)).toEqual(['Task ID', 'Name', 'Section/Column']);
    expect(exported).toHaveLength(5);

    const [h2, ...r2] = parseCsv(toCsv(exported));
    const again = buildFragment(ws, h2!, r2, guessMapping(h2!, ws), { projectId: first.projectId, projectName: '' });
    expect(again.projectId).toBe(first.projectId);
    expect(again.fragment.projects).toEqual({});
    expect(Object.keys(again.fragment.users!)).toEqual([]);
    expect(Object.keys(again.fragment.customFields!)).toEqual([]);
    mergeFragment(ws, again.fragment);
    attachToProject(ws, again.fragment, first.projectId);
    const doing = Object.values(ws.sections).find((s) => s.projectId === first.projectId && s.name === 'Doing')!;
    expect(doing.taskIds).toHaveLength(4);
    expect(ws.projects[first.projectId]!.sectionIds).toHaveLength(2);
  });
});
