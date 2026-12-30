/**
 * The parts of the Asana REST API (https://developers.asana.com) the sync reads and writes, and the sync's own state.
 * Asana ids are "gid" strings; Ovaro ids are its own. Links map one to the other per Ovaro workspace.
 */
export type Gid = string;

export interface AsanaUser {
  gid: Gid;
  name: string;
  email?: string;
}

export interface AsanaEnumOption {
  gid: Gid;
  name: string;
  color?: string;
  enabled?: boolean;
}

export interface AsanaCustomFieldValue {
  gid: Gid;
  name: string;
  /** text, number, enum, multi_enum, date, people, formula, custom_id … */
  resource_subtype?: string;
  type?: string;
  display_value?: string | null;
  text_value?: string | null;
  number_value?: number | null;
  enum_value?: AsanaEnumOption | null;
  multi_enum_values?: AsanaEnumOption[];
  date_value?: { date: string } | null;
  people_value?: AsanaUser[];
  enum_options?: AsanaEnumOption[];
  precision?: number;
  description?: string;
}

export interface AsanaTask {
  gid: Gid;
  name: string;
  notes?: string;
  completed: boolean;
  completed_at?: string | null;
  due_on?: string | null;
  start_on?: string | null;
  assignee?: AsanaUser | null;
  memberships?: { project?: { gid: Gid }; section?: { gid: Gid; name?: string } }[];
  parent?: { gid: Gid } | null;
  tags?: { gid: Gid; name: string; color?: string }[];
  followers?: AsanaUser[];
  num_subtasks?: number;
  resource_subtype?: 'default_task' | 'milestone' | 'approval' | 'section' | string;
  approval_status?: 'pending' | 'approved' | 'rejected' | 'changes_requested';
  custom_fields?: AsanaCustomFieldValue[];
  dependencies?: { gid: Gid }[];
  created_at?: string;
  modified_at?: string;
  created_by?: { gid: Gid } | null;
  num_likes?: number;
  /** Whether the connected user likes the task. */
  liked?: boolean;
}

export interface AsanaStory {
  gid: Gid;
  text?: string;
  type?: string;
  resource_subtype?: string;
  created_at: string;
  created_by?: AsanaUser | null;
}

/** A file or link on a task in Asana. */
export interface AsanaAttachment {
  gid: Gid;
  name: string;
  /** "external" for a link, else an uploaded file. */
  resource_subtype?: string;
  /** Opens it in Asana (stays valid, unlike the download URL). */
  permanent_url?: string | null;
  view_url?: string | null;
}

export interface AsanaProject {
  gid: Gid;
  name: string;
  color?: string | null;
  notes?: string;
  archived?: boolean;
  due_on?: string | null;
  start_on?: string | null;
  workspace?: { gid: Gid };
}

export interface AsanaSection {
  gid: Gid;
  name: string;
}

/** Everything one pull reads of a project. */
export interface RemoteProject {
  project: AsanaProject;
  sections: AsanaSection[];
  /** Top-level tasks in project order, then subtasks (each with `parent`), in their order. */
  tasks: AsanaTask[];
  /** Comments per task gid. */
  stories: Record<Gid, AsanaStory[]>;
  /** Attachments per task gid (read together with the comments). */
  attachments?: Record<Gid, AsanaAttachment[]>;
  /** The project's custom fields (also premium ones, with all options), even those no task uses yet. */
  fieldSettings?: { custom_field: AsanaCustomFieldValue; is_important?: boolean }[];
  /** Why the field definitions could not be read (e.g. Asana answers 402 for premium features on a free plan). */
  fieldSettingsError?: string;
  me: AsanaUser;
}

/** What a task looked like after the last sync, on both sides – to tell who changed what since. */
export interface Snapshot {
  name: string;
  notes: string;
  completed: boolean;
  dueOn: string | null;
  startOn: string | null;
  assignee: Gid | null;
  section: Gid | null;
  parent: Gid | null;
  /** Tag gids, sorted (missing in snapshots from before tags were synced: unknown). */
  tags?: Gid[];
  /** Gids of the tasks this one waits on, sorted (missing in older snapshots: unknown). */
  dependencies?: Gid[];
  /** Gids of the followers Asana knows, sorted (missing in older snapshots: unknown). */
  followers?: Gid[];
  /** Whether I like it (missing in older snapshots: unknown). */
  liked?: boolean;
  /** Custom field values by field gid, as JSON-comparable values. */
  fields: Record<Gid, unknown>;
  /** Asana's `modified_at` at the last sync. */
  remoteModifiedAt: string;
}

/**
 * Both sides changed the same thing differently since the last sync. Nothing is overwritten until the user picks a
 * side; `local`/`remote` are the values in snapshot form (gids), the texts are for showing them.
 */
export interface Conflict {
  /** A snapshot key, `field:<gid>`, `sectionName`, `projectName`, or `deleted` (deleted here, changed in Asana). */
  key: string;
  /** The Ovaro project the thing belongs to (synced again after the conflict is resolved). */
  projectId: string;
  /** Name of the task, section or project. */
  name: string;
  /** Name of the custom field for `field:<gid>`. */
  label?: string;
  local: unknown;
  remote: unknown;
  localText: string;
  remoteText: string;
  /** When each side last changed (ISO), to tell which is newer. */
  localAt: string;
  remoteAt: string;
  /** The user keeps Ovaro's value here only: nothing goes in or out for it until they sync it or Asana changes it again. */
  kept?: boolean;
  /** Kept for good: the user does not care, so they are not asked again even when Asana changes it. */
  ignored?: boolean;
}

/** One change a sync made, for the report: brought in from Asana or sent there. */
export interface Change {
  dir: 'in' | 'out';
  /** The Ovaro project it happened in. */
  project?: string;
  name: string;
  /** A snapshot key, `field:<gid>` (with `label`), `created`, `deleted`, `sectionName` or `projectName`. */
  key: string;
  label?: string;
  from: string;
  to: string;
}

/** Ovaro id ↔ Asana gid, per kind, for one Ovaro workspace; plus snapshots and sync times. */
export interface Links {
  projects: Record<string, Gid>;
  sections: Record<string, Gid>;
  tasks: Record<string, Gid>;
  users: Record<string, Gid>;
  fields: Record<string, Gid>;
  options: Record<string, Gid>;
  tags: Record<string, Gid>;
  stories: Record<string, Gid>;
  snapshots: Record<string, Snapshot>;
  syncedAt: Record<string, string>;
  /** Projects that sync by themselves (every few minutes and after changes). */
  auto: Record<string, boolean>;
  /** Names of linked projects and sections at the last sync, to tell a rename here. */
  names: Record<string, string>;
  /** Open conflicts by Ovaro id (task, section or project). */
  conflicts: Record<string, Conflict[]>;
  /** Attachments: Ovaro id → gid. */
  attachments: Record<string, Gid>;
  /** Order at the last sync, as gids: `p:<projectId>` its sections, `s:<sectionId>` the tasks in a section. */
  order: Record<string, Gid[]>;
  /** Linked projects deleted here, by Ovaro id: `original` deletes them in Asana too, otherwise only the links go. */
  removed: Record<string, { original: boolean; taskIds: string[]; sectionIds: string[] }>;
}

export const emptyLinks = (): Links => ({
  projects: {},
  sections: {},
  tasks: {},
  users: {},
  fields: {},
  options: {},
  tags: {},
  stories: {},
  snapshots: {},
  syncedAt: {},
  auto: {},
  names: {},
  conflicts: {},
  order: {},
  attachments: {},
  removed: {},
});

/** gid → Ovaro id for one kind. */
export const invert = (map: Record<string, Gid>): Record<Gid, string> =>
  Object.fromEntries(Object.entries(map).map(([id, gid]) => [gid, id]));
