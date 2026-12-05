import type { Color, Task, Workspace } from '@/plugin-api';

/** Swimlanes of the board: horizontal bands that split every column by assignee or by an enum field's option. */

/** `assignee` or `field:<id>` of an enum field. */
export type LaneBy = string;

export interface Lane {
  key: string;
  /** Person or option name; empty for the lane of tasks without a value. */
  label: string;
  color?: Color;
  /** What a card dropped into the lane gets: a user id or option id, null for none. */
  value: string | null;
  /** One cell per column, in column order. */
  cells: { sectionId: string; tasks: Task[] }[];
}

/**
 * The lanes for `by` over the board's columns: one per person or option (in workspace / option order), then one for
 * tasks without a value. A value that no longer exists counts as none. `hideEmpty` drops lanes without cards.
 */
export function lanesOf(ws: Workspace, by: LaneBy, columns: { sectionId?: string; tasks: Task[] }[], hideEmpty: boolean): Lane[] {
  const field = by.startsWith('field:') ? ws.customFields[by.slice(6)] : undefined;
  const choices =
    by === 'assignee'
      ? Object.values(ws.users).map((u) => ({ id: u.id, name: u.name, color: u.color }))
      : (field?.options ?? []).map((o) => ({ id: o.id, name: o.name, color: o.color }));
  const known = new Set(choices.map((c) => c.id));
  const valueOf = (task: Task): string | null => {
    const raw = by === 'assignee' ? task.assigneeId : field && task.values[field.id];
    return typeof raw === 'string' && known.has(raw) ? raw : null;
  };
  const lanes: Lane[] = [...choices, { id: null, name: '', color: undefined }].map((c) => ({
    key: c.id ?? 'none',
    label: c.name,
    color: c.color,
    value: c.id,
    cells: columns.map((col) => ({ sectionId: col.sectionId ?? '', tasks: col.tasks.filter((task) => valueOf(task) === c.id) })),
  }));
  return hideEmpty ? lanes.filter((lane) => lane.cells.some((cell) => cell.tasks.length)) : lanes;
}
