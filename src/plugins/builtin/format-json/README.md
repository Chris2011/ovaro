# Plugin `format-json`

![JSON import & export](../../../../docs/screenshots/data.png)

JSON import and export of one project.

- Data format `json` (scope `project`). `write` produces `{ data: [task] }` with `gid`, `name`, `notes`,
  `completed`, `completed_at`, `assignee { name, email }`, `start_on`, `due_on`, `memberships [{ project, section }]`,
  `tags`, `parent`, `custom_fields [{ name, display_value }]`.
- `read` accepts that shape (sections from memberships, people by email or name, subtasks by `parent.gid`, custom
  fields as number or text) and Ovaro's own project JSON (records `projects`, `sections`, `tasks` …; ids are renewed).
- Project menu "Export JSON" runs `format-json.exportProject { projectId }`.
