/**
 * Ovaro workspace model, schema version 1 (MASTERPLAN 5.4). One workspace is one plain JSON document (no classes),
 * so it can be cloned for undo, stored in IndexedDB, exported and imported as a whole. Entities live in records keyed
 * by id; order lives in id arrays on the parent (`Project.sectionIds`, `Section.taskIds`, `Task.subtaskIds`).
 * Dates without a time are `YYYY-MM-DD` strings, moments are ISO strings.
 */

export type Id = string;
export type IsoDate = string;
export type IsoDateTime = string;

export interface Workspace {
  schema: 1;
  id: Id;
  name: string;
  /** The person using Ovaro on this device; everything "mine" (My tasks, Inbox) is theirs. */
  meId: Id;
  users: Record<Id, User>;
  teams: Record<Id, Team>;
  projects: Record<Id, Project>;
  sections: Record<Id, Section>;
  tasks: Record<Id, Task>;
  customFields: Record<Id, CustomField>;
  tags: Record<Id, Tag>;
  stories: Record<Id, Story>;
  statusUpdates: Record<Id, StatusUpdate>;
  goals: Record<Id, Goal>;
  portfolios: Record<Id, Portfolio>;
  messages: Record<Id, Message>;
  rules: Record<Id, Rule>;
  forms: Record<Id, Form>;
  templates: Record<Id, Template>;
  pages: Record<Id, Page>;
  notifications: Record<Id, Notification>;
  attachments: Record<Id, Attachment>;
  timeEntries: Record<Id, TimeEntry>;
  tables: Record<Id, Table>;
  dashboards: Record<Id, Dashboard>;
  /** Weekly timesheets handed in for approval, by `<userId>:<week start>` (older workspaces may lack it). */
  timesheets?: Record<string, Timesheet>;
  /** Bundles of fields, sections and rules that several projects share (older workspaces may lack it). */
  bundles?: Record<Id, Bundle>;
  /** Sidebar favourites in their order, e.g. `project:<id>`, `portfolio:<id>`, `goal:<id>`. */
  favorites: string[];
  /** Recently opened things, newest first (same refs as favourites). */
  recent: string[];
  meta: { createdAt: IsoDateTime; updatedAt: IsoDateTime; source?: { importer: string; fileName?: string } };
  /** Workspace-wide settings; missing ones use their defaults. */
  settings?: { subtaskDepth?: number };
}

export type Color =
  | 'none'
  | 'red'
  | 'orange'
  | 'yellow-orange'
  | 'yellow'
  | 'yellow-green'
  | 'green'
  | 'blue-green'
  | 'aqua'
  | 'blue'
  | 'indigo'
  | 'purple'
  | 'magenta'
  | 'hot-pink'
  | 'pink'
  | 'cool-gray';

export interface User {
  id: Id;
  name: string;
  email: string;
  color: Color;
  /** Job title shown on profile cards. */
  title?: string;
  /** Hours per week, for workload. */
  capacity: number;
  /** Out of office, inclusive. */
  vacation?: { from: IsoDate; to: IsoDate };
  role: 'admin' | 'member' | 'guest';
  /** An AI teammate: tasks assigned to it are worked on by the AI with these instructions (plugin `ai-teammates`). */
  ai?: { instructions: string };
}

export interface Team {
  id: Id;
  name: string;
  description: string;
  memberIds: Id[];
  color: Color;
}

export type Privacy = 'public' | 'team' | 'private';

export type ProjectViewKind =
  | 'overview'
  | 'list'
  | 'board'
  | 'timeline'
  | 'gantt'
  | 'calendar'
  | 'workflow'
  | 'dashboard'
  | 'messages'
  | 'files'
  | 'note'
  | (string & {});

/** How one view of a project is set up: what it groups, sorts and filters by and which fields it shows. */
export interface ViewConfig {
  groupBy?: 'section' | 'assignee' | 'due' | 'completed' | `field:${Id}` | 'none';
  sortBy?: 'manual' | 'due' | 'start' | 'assignee' | 'created' | 'modified' | 'likes' | 'name' | `field:${Id}`;
  sortDir?: 'asc' | 'desc';
  filter?: TaskFilter;
  /** Columns (List) or card fields (Board) that are hidden. */
  hiddenFields?: string[];
  /** Board: show subtasks on cards; Calendar: show weekends … free per view. */
  options?: Record<string, unknown>;
}

export interface TaskFilter {
  completion?: 'incomplete' | 'completed' | 'all';
  completedSinceDays?: number;
  assigneeIds?: Id[];
  due?: 'overdue' | 'today' | 'this-week' | 'next-week' | 'no-date';
  tagIds?: Id[];
  fieldValues?: Record<Id, string[]>;
  text?: string;
}

export interface Project {
  id: Id;
  /** `my-tasks`: a person's private list (one per user); `project`: everything else. */
  kind: 'project' | 'my-tasks';
  name: string;
  color: Color;
  icon: string;
  teamId?: Id;
  ownerId: Id;
  memberIds: Id[];
  privacy: Privacy;
  description: string;
  sectionIds: Id[];
  /** Fields added to this project, in column order. */
  customFieldIds: Id[];
  /** Tabs in the project header, in order; the first is opened by default. */
  views: ProjectViewKind[];
  viewConfigs: Partial<Record<ProjectViewKind, ViewConfig>>;
  startOn?: IsoDate;
  dueOn?: IsoDate;
  archived: boolean;
  /** Newest status update id. */
  statusId?: Id;
  /** Key resources and the project brief (Overview tab). */
  brief?: string;
  resources: { title: string; url: string }[];
  /** Baselines of the timeline: frozen start/due per task. */
  baselines: { id: Id; name: string; at: IsoDateTime; dates: Record<Id, { startOn?: IsoDate; dueOn?: IsoDate }> }[];
  /**
   * Mirrored from another app (a sync plugin sets it): shown as a badge in the header and the sidebar. `paused`: it was
   * imported from there, but the sync is off.
   */
  source?: { app: string; label: string; id: string; url?: string; paused?: boolean };
  createdAt: IsoDateTime;
}

export interface Section {
  id: Id;
  projectId: Id;
  name: string;
  taskIds: Id[];
  /** Board: tasks moved here become complete (a "Done" column). */
  marksComplete?: boolean;
  /** Board: work-in-progress limit. */
  wipLimit?: number;
}

export type TaskType = 'task' | 'milestone' | 'approval';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'changes_requested';

export interface Recurrence {
  freq: 'daily' | 'weekly' | 'monthly' | 'yearly' | 'periodically';
  interval: number;
  /** Weekly: 0 = Sunday … 6 = Saturday. */
  weekdays?: number[];
  /** Periodically: days after completion. */
  afterDays?: number;
}

export interface Task {
  id: Id;
  /** Its number in the workspace (`#123`), given by the server when the task is stored; unique, never reused. */
  number?: number;
  name: string;
  /** Description as Markdown (bold, lists, links, @mentions as `@[name](user:<id>)`). */
  notes: string;
  type: TaskType;
  approvalStatus?: ApprovalStatus;
  assigneeId?: Id;
  startOn?: IsoDate;
  dueOn?: IsoDate;
  /** Due time, when the due date has one (HH:mm). */
  dueTime?: string;
  completed: boolean;
  completedAt?: IsoDateTime;
  completedById?: Id;
  parentId?: Id;
  subtaskIds: Id[];
  /** Multi-homing: the task appears in every project here, in that section. */
  memberships: { projectId: Id; sectionId: Id }[];
  tagIds: Id[];
  followerIds: Id[];
  /** Tasks this one waits for ("blocked by"). */
  dependencyIds: Id[];
  values: Record<Id, FieldValue>;
  likes: Id[];
  recurrence?: Recurrence;
  /** Estimated and actual time in minutes (time tracking). */
  estimateMinutes?: number;
  createdAt: IsoDateTime;
  createdById: Id;
  modifiedAt: IsoDateTime;
}

export type CustomFieldType =
  | 'text'
  | 'number'
  | 'enum'
  | 'multi_enum'
  | 'date'
  | 'people'
  | 'formula'
  | 'currency'
  | 'percent'
  | 'checkbox'
  | 'reference';

export interface EnumOption {
  id: Id;
  name: string;
  color: Color;
  enabled: boolean;
}

export interface CustomField {
  id: Id;
  name: string;
  description: string;
  type: CustomFieldType;
  options: EnumOption[];
  /** Number, currency, percent: digits after the point. */
  precision: number;
  currency?: string;
  /** Formula fields: an expression over other fields, e.g. `{Cost} * {Hours}` or `sum(subtasks.{Points})`. */
  formula?: string;
  /** Shared in the field library (all projects may add it) or local to one project. */
  scope: 'library' | 'project';
}

export type FieldValue = string | number | boolean | Id[] | null;

export interface Tag {
  id: Id;
  name: string;
  color: Color;
}

/** Comments and the activity log of a task, project, message or goal. */
export interface Story {
  id: Id;
  target: Ref;
  kind: 'comment' | 'activity';
  authorId: Id;
  /** Markdown; activity stories hold an i18n key plus params instead. */
  text: string;
  params?: Record<string, string>;
  createdAt: IsoDateTime;
  likes: Id[];
  pinned?: boolean;
  attachmentIds?: Id[];
}

export interface Ref {
  type: 'task' | 'project' | 'portfolio' | 'goal' | 'message' | 'page' | 'team';
  id: Id;
}

export type StatusColor = 'on_track' | 'at_risk' | 'off_track' | 'on_hold' | 'complete' | 'achieved' | 'partial' | 'missed' | 'dropped';

export interface StatusUpdate {
  id: Id;
  target: Ref;
  status: StatusColor;
  title: string;
  /** Summary, then sections like "What we've accomplished", "What's next" – Markdown. */
  text: string;
  authorId: Id;
  createdAt: IsoDateTime;
}

export interface GoalMetric {
  kind: 'percent' | 'number' | 'currency' | 'none';
  initial: number;
  target: number;
  current: number;
  unit?: string;
  /** Where progress comes from. */
  source: 'manual' | 'subgoals' | 'projects' | 'tasks';
}

export interface Goal {
  id: Id;
  name: string;
  description: string;
  ownerId: Id;
  /** Company goal when empty, else a team goal. */
  teamId?: Id;
  /** e.g. `2026`, `Q4 2026`, `H2 2026`. */
  timePeriod: string;
  parentId?: Id;
  supportingProjectIds: Id[];
  supportingPortfolioIds: Id[];
  metric: GoalMetric;
  status?: StatusColor;
  memberIds: Id[];
  /** Weight of each sub-goal in the parent's progress (default 1). */
  weights?: Record<Id, number>;
  createdAt: IsoDateTime;
}

export interface Portfolio {
  id: Id;
  name: string;
  color: Color;
  ownerId: Id;
  memberIds: Id[];
  /** Projects and nested portfolios, in order: `project:<id>` or `portfolio:<id>`. */
  items: string[];
  customFieldIds: Id[];
  /** Field values of its rows: item (`project:<id>` …) → field id → value. */
  values?: Record<string, Record<Id, FieldValue>>;
  privacy: Privacy;
  createdAt: IsoDateTime;
}

/** Messages: conversations in a project or team (not tied to one task). */
export interface Message {
  id: Id;
  target: Ref;
  title: string;
  text: string;
  authorId: Id;
  recipientIds: Id[];
  likes?: Id[];
  createdAt: IsoDateTime;
}

/** Automation: when something happens (trigger) and checks pass, do something (actions). */
export interface Rule {
  id: Id;
  projectId: Id;
  name: string;
  enabled: boolean;
  trigger: RuleTrigger;
  conditions: RuleCondition[];
  actions: RuleAction[];
  /** Run instead when the trigger happens but a condition does not hold (only with conditions). */
  elseActions?: RuleAction[];
  /** Set when a bundle added the rule: applying the bundle again replaces it. */
  bundleId?: Id;
  createdById: Id;
  runs: number;
  /** Last runs, newest first (kept short). */
  log?: { at: IsoDateTime; taskId?: Id; ok: boolean; message?: string }[];
}

/** A rule as a bundle keeps it: without project, id and run history; sections as `§section:<name>§`. */
export type BundleRule = Pick<Rule, 'name' | 'trigger' | 'conditions' | 'actions' | 'elseActions'> & { enabled?: boolean };

/** Fields, section names and rules that several projects share; applying it again brings its changes to all of them. */
export interface Bundle {
  id: Id;
  name: string;
  fieldIds: Id[];
  sections: string[];
  rules: BundleRule[];
  projectIds: Id[];
  createdAt: IsoDateTime;
}

export type RuleTrigger =
  | { type: 'task-added'; sectionId?: Id }
  | { type: 'task-moved'; sectionId: Id }
  | { type: 'task-completed' }
  | { type: 'task-incomplete' }
  | { type: 'assignee-changed' }
  | { type: 'due-changed' }
  | { type: 'field-changed'; fieldId: Id; optionId?: Id }
  | { type: 'tag-added'; tagId?: Id }
  | { type: 'overdue' }
  | { type: 'due-soon'; days: number }
  | { type: 'comment-added' }
  | { type: 'approval-changed'; status?: ApprovalStatus }
  | { type: 'form-submitted'; formId?: Id }
  | { type: 'schedule'; every: 'day' | 'week' | 'month'; at: string };

export type RuleCondition =
  | { type: 'assignee-is'; userId: Id | null }
  | { type: 'field-is'; fieldId: Id; value: FieldValue }
  | { type: 'tag-is'; tagId: Id }
  | { type: 'section-is'; sectionId: Id }
  | { type: 'is-subtask'; value: boolean }
  | { type: 'due-is'; value: 'set' | 'unset' | 'overdue' };

export type RuleAction =
  | { type: 'move-to-section'; sectionId: Id }
  | { type: 'set-assignee'; userId: Id | null }
  | { type: 'set-due'; daysFromNow: number | null }
  | { type: 'set-field'; fieldId: Id; value: FieldValue }
  | { type: 'complete'; value: boolean }
  | { type: 'add-tag'; tagId: Id }
  | { type: 'add-to-project'; projectId: Id; sectionId?: Id }
  | { type: 'add-comment'; text: string }
  | { type: 'add-followers'; userIds: Id[] }
  | { type: 'add-subtasks'; names: string[] }
  | { type: 'apply-task-template'; templateId: Id }
  | { type: 'notify'; text: string }
  | { type: 'ai'; prompt: string };

export interface FormQuestion {
  id: Id;
  label: string;
  help?: string;
  kind: 'name' | 'description' | 'short-text' | 'long-text' | 'single-select' | 'multi-select' | 'date' | 'number' | 'email' | 'attachment';
  required: boolean;
  /** Answers go into this custom field. */
  fieldId?: Id;
  options?: string[];
  /** Branching: show only when the question `id` was answered with `value`. */
  showIf?: { questionId: Id; value: string };
}

export interface Form {
  id: Id;
  projectId: Id;
  name: string;
  description: string;
  questions: FormQuestion[];
  sectionId?: Id;
  assigneeId?: Id;
  open: boolean;
  submissions: number;
}

export interface Template {
  id: Id;
  kind: 'project' | 'task';
  name: string;
  description: string;
  /** Project templates: a workspace fragment (project + sections + tasks …) with relative dates; task templates: a task tree. */
  data: unknown;
  createdById: Id;
  createdAt: IsoDateTime;
}

/** Knowledge pages ("Wiki"): nested Markdown documents, optionally attached to a project. */
export interface Page {
  id: Id;
  title: string;
  icon: string;
  content: string;
  parentId?: Id;
  projectId?: Id;
  authorId: Id;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export interface Notification {
  id: Id;
  userId: Id;
  /** i18n key below `inbox.kinds.` */
  kind:
    | 'assigned'
    | 'comment'
    | 'mention'
    | 'completed'
    | 'due-soon'
    | 'status'
    | 'message'
    | 'approval'
    | 'liked'
    | 'added-follower'
    | 'rule';
  target: Ref;
  actorId?: Id;
  text?: string;
  createdAt: IsoDateTime;
  read: boolean;
  archived: boolean;
  bookmarked?: boolean;
}

export interface Attachment {
  id: Id;
  target: Ref;
  name: string;
  mime: string;
  size: number;
  /** Key of the file's bytes in the `files` table (kept out of the workspace JSON), or an external URL. */
  blobKey?: string;
  url?: string;
  uploadedById: Id;
  createdAt: IsoDateTime;
  /** Proofing: notes pinned to a spot of an image; each one is a subtask of the task, done when it is completed. */
  annotations?: Annotation[];
}

/** A note on a spot of an image (`x`, `y` from 0 to 1 of its width and height). */
export interface Annotation {
  id: Id;
  x: number;
  y: number;
  /** The subtask that carries the note's text. */
  taskId: Id;
  authorId: Id;
  createdAt: IsoDateTime;
}

/** Tables (Knowledge hub): a light database with typed columns. */
export interface Table {
  id: Id;
  name: string;
  icon: string;
  columns: TableColumn[];
  rows: TableRow[];
  projectId?: Id;
  createdAt: IsoDateTime;
}

export interface TableColumn {
  id: Id;
  name: string;
  type: 'text' | 'number' | 'select' | 'date' | 'person' | 'checkbox' | 'url';
  options?: EnumOption[];
  width?: number;
}

export interface TableRow {
  id: Id;
  values: Record<Id, FieldValue>;
}

/** A reporting dashboard: charts over tasks, projects, goals or time; for a project, a portfolio or the whole workspace. */
export interface Dashboard {
  id: Id;
  name: string;
  /** None: universal reporting across the workspace. */
  target?: Ref;
  charts: Chart[];
  createdAt: IsoDateTime;
}

export interface Chart {
  id: Id;
  title: string;
  kind: 'bar' | 'column' | 'line' | 'donut' | 'number' | 'burnup' | 'burndown' | 'lollipop';
  source: 'tasks' | 'projects' | 'goals' | 'time';
  /** e.g. `section`, `assignee`, `project`, `completed`, `due`, `field:<id>`, `week`. */
  groupBy: string;
  /** `count`, `sum:<fieldId>`, `avg:<fieldId>`, `minutes`. */
  measure: string;
  filter?: TaskFilter & { projectIds?: Id[] };
  size?: 'half' | 'full';
}

/** A person's week of time entries handed in: locked while submitted or approved. */
export interface Timesheet {
  userId: Id;
  /** Monday of the week (YYYY-MM-DD). */
  week: IsoDate;
  status: 'submitted' | 'approved' | 'rejected';
  submittedAt: IsoDateTime;
  decidedById?: Id;
  decidedAt?: IsoDateTime;
  /** Why it went back (rejected). */
  note?: string;
}

export interface TimeEntry {
  id: Id;
  taskId: Id;
  userId: Id;
  minutes: number;
  date: IsoDate;
  note?: string;
}
