# Plugin `format-csv`

![CSV import & export](../../../../docs/screenshots/data.png)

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
