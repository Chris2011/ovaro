import { dates, type CustomField, type FieldValue, type Form, type FormQuestion, type Id, type Workspace } from '@/plugin-api';

/** What someone answered, by question id: text, or the chosen options of a multi-select. */
export type Answers = Record<Id, string | string[] | number | undefined>;

const asList = (a: Answers[Id]): string[] => (Array.isArray(a) ? a : a === undefined || a === '' ? [] : [String(a)]);
const filled = (a: Answers[Id]) => asList(a).some((x) => x.trim() !== '');

/** Questions shown for these answers: branching (`showIf`) hides a question until its question got that answer. */
export function visibleQuestions(form: Form, answers: Answers): FormQuestion[] {
  const shown = new Set<Id>();
  for (const q of form.questions) {
    if (!q.showIf || (shown.has(q.showIf.questionId) && asList(answers[q.showIf.questionId]).includes(q.showIf.value))) {
      shown.add(q.id);
    }
  }
  return form.questions.filter((q) => shown.has(q.id));
}

/** Required questions that are shown but not answered. */
export const missingRequired = (form: Form, answers: Answers): Id[] =>
  visibleQuestions(form, answers)
    .filter((q) => q.required && !filled(answers[q.id]))
    .map((q) => q.id);

/** The options a select question offers: its field's options, or its own. */
export function optionsOf(ws: Workspace, q: FormQuestion): string[] {
  const field = q.fieldId ? ws.customFields[q.fieldId] : undefined;
  return field && ['enum', 'multi_enum'].includes(field.type)
    ? field.options.filter((o) => o.enabled).map((o) => o.name)
    : (q.options ?? []);
}

/** An answer as the value of a custom field; undefined when it does not fit. */
export function fieldValue(ws: Workspace, field: CustomField, answer: Answers[Id]): FieldValue | undefined {
  const list = asList(answer).filter((x) => x.trim());
  const option = (name: string) => field.options.find((o) => o.id === name || o.name.toLowerCase() === name.toLowerCase())?.id;
  switch (field.type) {
    case 'enum':
      return list[0] ? option(list[0]) : undefined;
    case 'multi_enum': {
      const ids = list.map(option).filter((x): x is Id => !!x);
      return ids.length ? ids : undefined;
    }
    case 'number':
    case 'currency':
    case 'percent':
      return list[0] !== undefined && Number.isFinite(Number(list[0])) ? Number(list[0]) : undefined;
    case 'checkbox':
      return list.length ? !['no', 'nein', 'false', '0'].includes(list[0]!.toLowerCase()) : undefined;
    case 'people': {
      const ids = list
        .map((x) => Object.values(ws.users).find((u) => u.id === x || u.email === x || u.name.toLowerCase() === x.toLowerCase())?.id)
        .filter((x): x is Id => !!x);
      return ids.length ? ids : undefined;
    }
    case 'date':
    case 'text':
      return list.length ? list.join(', ') : undefined;
    default:
      return undefined;
  }
}

/**
 * The task a submission becomes: its name (the name question, else form name and date), its description (the
 * description question, then every other answer that has no field, as "**Question:** answer") and field values.
 */
export function buildSubmission(
  ws: Workspace,
  form: Form,
  answers: Answers,
  today = dates.today(),
): { name: string; notes: string; values: Record<Id, FieldValue> } {
  let name = '';
  const notes: string[] = [];
  const extra: string[] = [];
  const values: Record<Id, FieldValue> = {};
  for (const q of visibleQuestions(form, answers)) {
    const a = answers[q.id];
    if (!filled(a)) {
      continue;
    }
    const text = asList(a).join(', ');
    if (q.kind === 'name') {
      name ||= text.trim();
      continue;
    }
    if (q.kind === 'description') {
      notes.push(text);
      continue;
    }
    const field = q.fieldId ? ws.customFields[q.fieldId] : undefined;
    const value = field && fieldValue(ws, field, a);
    if (field && value !== undefined) {
      values[field.id] = value;
    } else {
      extra.push(`**${q.label}:** ${text}`);
    }
  }
  return { name: name || `${form.name} – ${today}`, notes: [...notes, ...extra].join('\n\n'), values };
}
