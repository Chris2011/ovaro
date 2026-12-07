# Plugin `more-formats` – More formats

![More formats](../../docs/screenshots/data.png)

More formats for **Import & Export**: a calendar export and a Trello import.

## Calendar export (.ics)

Calendar export as iCalendar (`.ics`, RFC 5545).

- Data format `ical` (scope `project`, write only): one all-day `VEVENT` per task with a due date (from the start
  date, if earlier, to the end of the due date). Completed tasks get a check mark in front of the name.
- Command `format-ical.exportProject { projectId }` (project "…" menu) and `format-ical.myTasks` (palette).
- `ical.ts` is pure and tested (`test/unit/ical.test.ts`): text escaping, line folding at 75 octets (UTF-8 safe),
  `VEVENT` and `VTODO` output.

A live subscription URL is not possible in a local-first app without a server; the file is a snapshot.

## Trello import

Imports a Trello board export (Board menu > Print, export and share > Export as JSON) as a new project.

- Data format `trello` (extension `json`, read only) and the palette command `format-trello.import`, which runs
  `data.import { formatId: 'trello' }`.
- Lists → sections (by position), cards → tasks (`desc`, `start`, `due`, `closed`/`dueComplete` → completed, labels →
  tags, first member → assignee), checklist items → subtasks, members → people (matched by name, else created).
- `trello.ts` is pure and tested (`test/unit/trello.test.ts`).
