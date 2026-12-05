import type { Id, Rule, Section, Workspace } from '@/plugin-api';
import { ROUND_ROBIN } from './engine';

/** A rule without what the command fills in. */
export type RuleDraft = Pick<Rule, 'name' | 'trigger' | 'conditions' | 'actions'>;

export interface Preset {
  id: string;
  icon: string;
  build(ws: Workspace, projectId: Id, t: (key: string) => string): RuleDraft;
}

const sections = (ws: Workspace, projectId: Id): Section[] =>
  (ws.projects[projectId]?.sectionIds ?? []).map((id) => ws.sections[id]).filter((s): s is Section => !!s);

/** The "Done" section: marked as done, or named like it, else the last one. */
export function doneSection(ws: Workspace, projectId: Id): Id {
  const all = sections(ws, projectId);
  return (all.find((s) => s.marksComplete) ?? all.find((s) => /done|erledigt|fertig|complete/i.test(s.name)) ?? all.at(-1))?.id ?? '';
}

const firstSection = (ws: Workspace, projectId: Id): Id => sections(ws, projectId)[0]?.id ?? '';

/** The rule gallery: common rules, ready to adjust. */
export const PRESETS: Preset[] = [
  {
    id: 'doneComplete',
    icon: 'check-circle',
    build: (ws, p, t) => ({
      name: t('rules.presets.doneComplete'),
      trigger: { type: 'task-moved', sectionId: doneSection(ws, p) },
      conditions: [],
      actions: [{ type: 'complete', value: true }],
    }),
  },
  {
    id: 'roundRobin',
    icon: 'users',
    build: (_ws, _p, t) => ({
      name: t('rules.presets.roundRobin'),
      trigger: { type: 'task-added', sectionId: '' },
      conditions: [],
      actions: [{ type: 'set-assignee', userId: ROUND_ROBIN }],
    }),
  },
  {
    id: 'dueSoon',
    icon: 'clock',
    build: (_ws, _p, t) => ({
      name: t('rules.presets.dueSoon'),
      trigger: { type: 'due-soon', days: 1 },
      conditions: [],
      actions: [{ type: 'add-comment', text: t('rules.presets.dueSoonText') }],
    }),
  },
  {
    id: 'approvedMove',
    icon: 'approval',
    build: (ws, p, t) => ({
      name: t('rules.presets.approvedMove'),
      trigger: { type: 'approval-changed', status: 'approved' },
      conditions: [],
      actions: [{ type: 'move-to-section', sectionId: doneSection(ws, p) }],
    }),
  },
  {
    id: 'completedMove',
    icon: 'arrow-right',
    build: (ws, p, t) => ({
      name: t('rules.presets.completedMove'),
      trigger: { type: 'task-completed' },
      conditions: [],
      actions: [{ type: 'move-to-section', sectionId: doneSection(ws, p) }],
    }),
  },
  {
    id: 'overdue',
    icon: 'flag',
    build: (_ws, _p, t) => ({
      name: t('rules.presets.overdue'),
      trigger: { type: 'overdue' },
      conditions: [],
      actions: [
        { type: 'add-comment', text: t('rules.presets.overdueText') },
        { type: 'notify', text: t('rules.presets.overdueText') },
      ],
    }),
  },
  {
    id: 'formIntake',
    icon: 'form',
    build: (_ws, _p, t) => ({
      name: t('rules.presets.formIntake'),
      trigger: { type: 'form-submitted', formId: '' },
      conditions: [],
      actions: [{ type: 'set-due', daysFromNow: 3 }],
    }),
  },
  {
    id: 'reopenMove',
    icon: 'undo',
    build: (ws, p, t) => ({
      name: t('rules.presets.reopenMove'),
      trigger: { type: 'task-incomplete' },
      conditions: [],
      actions: [{ type: 'move-to-section', sectionId: firstSection(ws, p) }],
    }),
  },
];
