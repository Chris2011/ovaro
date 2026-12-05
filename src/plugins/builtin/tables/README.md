# Plugin `tables`

![Tables](../../../../docs/screenshots/tables.png)

Light databases of the Knowledge hub (package `knowledge`): `/tables` (all tables) and `/tables/:id`, sidebar entry
"Tables", Create menu entry "Table".

- Typed columns (`TableColumn.type`): text, number, select (options with colours), date, person, checkbox, url.
  Column menu: rename, retype (values convert through their text, a new select gets the distinct values as options),
  options, sort, delete.
- Cells are edited in place with the control of their type; text filter over all columns; CSV download.
- "Create tasks from rows": a task per row in a chosen project, the name from a chosen column, due date and assignee
  from the first date and person column.
- Commands (undoable): `table.create`, `table.update`, `table.delete`, `table.setCell`, `table.addRow`,
  `table.deleteRow`, `table.addColumn`, `table.updateColumn`, `table.deleteColumn`, `table.rowsToTasks`; plus
  `table.new` (Create menu) and `table.exportCsv`.
