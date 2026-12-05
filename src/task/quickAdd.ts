import { addDays, startOfWeek, today } from '@/shared/dates';
import type { Id, Workspace } from '@/workspace/types';

export interface QuickAddResult {
  name: string;
  assigneeId?: Id;
  projectId?: Id;
  dueOn?: string;
}

const WEEKDAYS: Record<string, number> = {
  mon: 1,
  monday: 1,
  mo: 1,
  montag: 1,
  tue: 2,
  tuesday: 2,
  di: 2,
  dienstag: 2,
  wed: 3,
  wednesday: 3,
  mi: 3,
  mittwoch: 3,
  thu: 4,
  thursday: 4,
  do: 4,
  donnerstag: 4,
  fri: 5,
  friday: 5,
  fr: 5,
  freitag: 5,
  sat: 6,
  saturday: 6,
  sa: 6,
  samstag: 6,
  sun: 0,
  sunday: 0,
  so: 0,
  sonntag: 0,
};

/**
 * Reads a quick-add line like "Call Mara tomorrow @mara #Website" (English and German date words):
 * `@name` assigns, `#project` files it, today/tomorrow/weekday/next week/YYYY-MM-DD set the due date.
 */
export function parseQuickAdd(ws: Workspace, line: string, now = today()): QuickAddResult {
  let rest = ` ${line} `;
  const result: QuickAddResult = { name: '' };

  const person = /\s@([\p{L}\d._-]+)/u.exec(rest);
  if (person) {
    const q = person[1]!.toLowerCase();
    const user =
      q === 'me' || q === 'ich'
        ? ws.users[ws.meId]
        : Object.values(ws.users).find((u) => u.name.toLowerCase().startsWith(q) || u.email.toLowerCase().startsWith(q));
    if (user) {
      result.assigneeId = user.id;
      rest = rest.replace(person[0], ' ');
    }
  }
  const project = /\s#([\p{L}\d._-]+)/u.exec(rest);
  if (project) {
    const q = project[1]!.toLowerCase();
    const p = Object.values(ws.projects).find((x) => x.kind === 'project' && x.name.toLowerCase().replace(/\s+/g, '').startsWith(q));
    if (p) {
      result.projectId = p.id;
      rest = rest.replace(project[0], ' ');
    }
  }
  const words: [RegExp, () => string][] = [
    [/\s(today|heute)\b/i, () => now],
    [/\s(tomorrow|morgen)\b/i, () => addDays(now, 1)],
    [/\s(next week|nächste woche)\b/i, () => addDays(startOfWeek(now), 7)],
    [/\s(\d{4}-\d{2}-\d{2})\b/, () => ''],
  ];
  for (const [re, date] of words) {
    const m = re.exec(rest);
    if (m) {
      result.dueOn = date() || m[1];
      rest = rest.replace(m[0], ' ');
      break;
    }
  }
  if (!result.dueOn) {
    const m = /\s(?:on |am )?([a-zäöü]+)\s*$/i.exec(rest.trimEnd() + ' ');
    const day = m ? WEEKDAYS[m[1]!.toLowerCase()] : undefined;
    if (m && day !== undefined) {
      const current = new Date(`${now}T00:00`).getDay();
      result.dueOn = addDays(now, (day - current + 7) % 7 || 7);
      rest = rest.replace(m[0], ' ');
    }
  }
  result.name = rest.replace(/\s+/g, ' ').trim();
  return result;
}
