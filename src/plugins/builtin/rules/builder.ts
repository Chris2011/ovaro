import { reactive } from 'vue';
import type { Id, Workspace } from '@/plugin-api';

/** A trigger, condition or action while it is edited: its type plus loose parameters (empty string = any / none). */
export interface Item {
  type: string;
  [key: string]: unknown;
}

/** The rule builder dialog, opened from the rule lists and through `rules.openBuilder` (e.g. the Workflow tab). */
export const builder = reactive({ open: false, projectId: '' as Id, ruleId: '' as Id, sectionId: '' as Id, preset: '' });

type Defaults = Record<string, (ws: Workspace, projectId: Id, sectionId: Id) => Record<string, unknown>>;

const firstSection = (ws: Workspace, p: Id) => ws.projects[p]?.sectionIds[0] ?? '';
const firstField = (ws: Workspace, p: Id) => ws.projects[p]?.customFieldIds[0] ?? '';
const firstTag = (ws: Workspace) => Object.keys(ws.tags)[0] ?? '';

export const TRIGGER_DEFAULTS: Defaults = {
  'task-added': () => ({ sectionId: '' }),
  'task-moved': (ws, p, s) => ({ sectionId: s || firstSection(ws, p) }),
  'field-changed': (ws, p) => ({ fieldId: firstField(ws, p), optionId: '' }),
  'tag-added': () => ({ tagId: '' }),
  'due-soon': () => ({ days: 2 }),
  'approval-changed': () => ({ status: '' }),
  'form-submitted': () => ({ formId: '' }),
  schedule: () => ({ every: 'week', at: '09:00' }),
};

export const CONDITION_DEFAULTS: Defaults = {
  'assignee-is': (ws) => ({ userId: ws.meId }),
  'field-is': (ws, p) => ({ fieldId: firstField(ws, p), value: null }),
  'tag-is': (ws) => ({ tagId: firstTag(ws) }),
  'section-is': (ws, p) => ({ sectionId: firstSection(ws, p) }),
  'is-subtask': () => ({ value: true }),
  'due-is': () => ({ value: 'overdue' }),
};

export const ACTION_DEFAULTS: Defaults = {
  'move-to-section': (ws, p) => ({ sectionId: firstSection(ws, p) }),
  'set-assignee': (ws) => ({ userId: ws.meId }),
  'set-due': () => ({ daysFromNow: 1 }),
  'set-field': (ws, p) => ({ fieldId: firstField(ws, p), value: null }),
  complete: () => ({ value: true }),
  'add-tag': (ws) => ({ tagId: firstTag(ws) }),
  'add-to-project': (ws, p) => ({
    projectId: Object.values(ws.projects).find((x) => x.kind === 'project' && x.id !== p && !x.archived)?.id ?? '',
    sectionId: '',
  }),
  'add-comment': () => ({ text: '' }),
  'add-followers': () => ({ userIds: [] }),
  'add-subtasks': () => ({ names: [] }),
  'apply-task-template': (ws) => ({ templateId: Object.values(ws.templates).find((x) => x.kind === 'task')?.id ?? '' }),
  notify: () => ({ text: '' }),
  ai: () => ({ prompt: '' }),
};

export const makeItem = (defaults: Defaults, type: string, ws: Workspace, projectId: Id, sectionId: Id = ''): Item => ({
  type,
  ...defaults[type]?.(ws, projectId, sectionId),
});
