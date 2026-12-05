# Plugin `format-ical`

![Calendar export (.ics)](../../../../docs/screenshots/data.png)

Calendar export as iCalendar (`.ics`, RFC 5545).

- Data format `ical` (scope `project`, write only): one all-day `VEVENT` per task with a due date (from the start
  date, if earlier, to the end of the due date). Completed tasks get a check mark in front of the name.
- Command `format-ical.exportProject { projectId }` (project "…" menu) and `format-ical.myTasks` (palette).
- `ical.ts` is pure and tested (`test/unit/ical.test.ts`): text escaping, line folding at 75 octets (UTF-8 safe),
  `VEVENT` and `VTODO` output.

A live subscription URL is not possible in a local-first app without a server; the file is a snapshot.
