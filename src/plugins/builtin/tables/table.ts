import type { FieldValue, Table, TableColumn, TableRow, Workspace } from '@/plugin-api';

export type ColumnType = TableColumn['type'];
export const COLUMN_TYPES: ColumnType[] = ['text', 'number', 'select', 'date', 'person', 'checkbox', 'url'];

/** A cell as plain text: for sorting, filtering, CSV and retyping. */
export function cellText(ws: Pick<Workspace, 'users'>, column: TableColumn, value: FieldValue | undefined): string {
  if (value == null || value === '') {
    return '';
  }
  switch (column.type) {
    case 'select':
      return column.options?.find((o) => o.id === value)?.name ?? '';
    case 'person':
      return ws.users[String(value)]?.name ?? '';
    case 'checkbox':
      return value ? 'true' : '';
    default:
      return String(value);
  }
}

/** A value of `column` read from text, for retyping a column; undefined when it does not fit. */
export function parseCell(ws: Pick<Workspace, 'users'>, column: TableColumn, text: string): FieldValue | undefined {
  const v = text.trim();
  if (!v) {
    return undefined;
  }
  switch (column.type) {
    case 'number': {
      const n = Number(v.replace(',', '.'));
      return Number.isFinite(n) ? n : undefined;
    }
    case 'date':
      return /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : undefined;
    case 'checkbox':
      return /^(true|yes|1|x|ja|✓)$/i.test(v);
    case 'select':
      return column.options?.find((o) => o.name.toLowerCase() === v.toLowerCase())?.id;
    case 'person':
      return Object.values(ws.users).find((u) => u.name.toLowerCase() === v.toLowerCase() || u.email.toLowerCase() === v.toLowerCase())?.id;
    default:
      return v;
  }
}

/** Rows whose text contains `filter` (any column), sorted by one column (empty cells last). */
export function visibleRows(
  ws: Pick<Workspace, 'users'>,
  table: Table,
  filter: string,
  sort?: { columnId: string; dir: 'asc' | 'desc' },
): TableRow[] {
  const q = filter.trim().toLowerCase();
  const rows = q
    ? table.rows.filter((r) => table.columns.some((c) => cellText(ws, c, r.values[c.id]).toLowerCase().includes(q)))
    : [...table.rows];
  const column = sort && table.columns.find((c) => c.id === sort.columnId);
  if (!sort || !column) {
    return rows;
  }
  const key = (r: TableRow) =>
    column.type === 'number' ? (r.values[column.id] as number | undefined) : cellText(ws, column, r.values[column.id]);
  return rows.sort((a, b) => {
    const x = key(a);
    const y = key(b);
    if (x === y) {
      return 0;
    }
    if (x === '' || x == null) {
      return 1;
    }
    if (y === '' || y == null) {
      return -1;
    }
    const order = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
    return sort.dir === 'asc' ? order : -order;
  });
}

/** The table as CSV (header with column names, CRLF line ends, fields quoted when needed). */
export function tableCsv(ws: Pick<Workspace, 'users'>, table: Table): string {
  const quote = (f: string) => (/[",\r\n]|^\s|\s$/.test(f) ? `"${f.replaceAll('"', '""')}"` : f);
  const lines = [table.columns.map((c) => c.name), ...table.rows.map((r) => table.columns.map((c) => cellText(ws, c, r.values[c.id])))];
  return lines.map((l) => l.map(quote).join(',')).join('\r\n');
}
