# Plugin `import-export` – Import and export

![Import and export](../../../../docs/screenshots/data.png)

Projects as CSV or JSON in and out, and a backup of the whole workspace. Each part registers a data format with the
`formats` service; **Import & Export** and the project's "…" menu use them.

## CSV

CSV import and export of projects.

- Data format `csv` (`csv`, `tsv`; scope `project`): `write` exports one row per task (subtasks after their parent):
  Task ID, Name, Section/Column, Assignee, Assignee Email, Start Date, Due Date, Completed, Completed At, Tags, Notes,
  Parent task, Blocked By, then custom fields by name. `read` (used by `data.import`) maps columns automatically
  into a new project.
- `format-csv.import { projectId? }` picks a file and opens `/format-csv/import`, where every column is mapped
  (task name, description, assignee by email or name – unknown people are created –, start, due, section, tags,
  completed, parent task by name – parents first –, blocked by names, custom field new or existing, ignore) with a
  preview of the first 10 rows; target is a new or an existing project.
- `format-csv.apply { fragment, projectId }` (undoable) merges the rows via `workspace.importFragment` and lists new
  sections, tasks and fields in the target project.
- `csv.ts` is pure and tested (`test/unit/csv.test.ts`): RFC 4180 parser, delimiter and date detection, mapping,
  fragment building, export round trip.

## JSON

JSON import and export of one project.

- Data format `json` (scope `project`). `write` produces `{ data: [task] }` with `gid`, `name`, `notes`,
  `completed`, `completed_at`, `assignee { name, email }`, `start_on`, `due_on`, `memberships [{ project, section }]`,
  `tags`, `parent`, `custom_fields [{ name, display_value }]`.
- `read` accepts that shape (sections from memberships, people by email or name, subtasks by `parent.gid`, custom
  fields as number or text) and Ovaro's own project JSON (records `projects`, `sections`, `tasks` …; ids are renewed).
- Project menu "Export JSON" runs `format-json.exportProject { projectId }`.

## Backup (.ovaro)

Ovaro's own file format: the whole workspace as JSON in a `.ovaro` file.

- Registers the data format `ovaro` (scope `workspace`) with the `formats` service; `read` returns
  `{ kind: 'workspace' }`, which the core validates, migrates and opens as a new workspace (new id).
- Adds the settings section "Backup & restore" with two buttons: `data.export { formatId: 'ovaro' }` and
  `data.import { formatId: 'ovaro' }`.
