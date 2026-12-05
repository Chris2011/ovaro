# Plugin `format-trello`

![Trello import](../../../../docs/screenshots/data.png)

Imports a Trello board export (Board menu > Print, export and share > Export as JSON) as a new project.

- Data format `trello` (extension `json`, read only) and the palette command `format-trello.import`, which runs
  `data.import { formatId: 'trello' }`.
- Lists → sections (by position), cards → tasks (`desc`, `start`, `due`, `closed`/`dueComplete` → completed, labels →
  tags, first member → assignee), checklist items → subtasks, members → people (matched by name, else created).
- `trello.ts` is pure and tested (`test/unit/trello.test.ts`).
