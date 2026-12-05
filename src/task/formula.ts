import { fieldText } from '@/workspace/queries';
import type { CustomField, Task, Workspace } from '@/workspace/types';

/**
 * Formula fields: arithmetic (+ − × ÷, parentheses) over number fields by name in braces, e.g. `{Cost} * {Hours}`,
 * plus `sum({Points})`, `avg({Points})`, `count()` and `done()` over the task's subtasks, and `progress()` (percent of
 * subtasks done). Parsed by a small recursive-descent parser – never `eval`.
 */
export function formulaValue(ws: Workspace, task: Task, field: CustomField): string {
  try {
    const n = evaluate(ws, task, field.formula ?? '');
    return Number.isFinite(n) ? n.toFixed(field.precision) : '';
  } catch {
    return '#ERR';
  }
}

function numberOf(ws: Workspace, task: Task, name: string): number {
  const field = Object.values(ws.customFields).find((f) => f.name.toLowerCase() === name.trim().toLowerCase());
  if (!field) {
    throw new Error(`unknown field ${name}`);
  }
  if (field.type === 'formula') {
    return evaluate(ws, task, field.formula ?? '');
  }
  const v = task.values[field.id];
  return typeof v === 'number' ? v : Number(fieldText(ws, field, v)) || 0;
}

export function evaluate(ws: Workspace, task: Task, source: string, depth = 0): number {
  if (depth > 5) {
    throw new Error('formula nesting too deep');
  }
  const subtasks = task.subtaskIds.map((id) => ws.tasks[id]).filter((t): t is Task => !!t);
  const tokens = source.match(/\{[^}]+\}|\d+(?:\.\d+)?|[a-z]+\(|[-+*/()]|,/gi) ?? [];
  let i = 0;
  const peek = () => tokens[i];
  const next = () => tokens[i++];

  const primary = (): number => {
    const tok = next();
    if (tok === undefined) {
      throw new Error('unexpected end');
    }
    if (tok === '(') {
      const v = expr();
      next();
      return v;
    }
    if (tok === '-') {
      return -primary();
    }
    if (tok.startsWith('{')) {
      return numberOf(ws, task, tok.slice(1, -1));
    }
    if (/^[a-z]+\($/i.test(tok)) {
      const fn = tok.slice(0, -1).toLowerCase();
      let arg: string | undefined;
      if (peek()?.startsWith('{')) {
        arg = next()!.slice(1, -1);
      }
      next(); // ')'
      const values = arg ? subtasks.map((s) => numberOf(ws, s, arg)) : [];
      switch (fn) {
        case 'sum':
          return values.reduce((a, b) => a + b, 0);
        case 'avg':
          return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
        case 'count':
          return subtasks.length;
        case 'done':
          return subtasks.filter((s) => s.completed).length;
        case 'progress':
          return subtasks.length ? (subtasks.filter((s) => s.completed).length / subtasks.length) * 100 : 0;
        default:
          throw new Error(`unknown function ${fn}`);
      }
    }
    return Number(tok);
  };
  const term = (): number => {
    let v = primary();
    while (peek() === '*' || peek() === '/') {
      const op = next();
      const r = primary();
      v = op === '*' ? v * r : v / r;
    }
    return v;
  };
  const expr = (): number => {
    let v = term();
    while (peek() === '+' || peek() === '-') {
      const op = next();
      const r = term();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  };
  return expr();
}
