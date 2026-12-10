# Changelog – List view

The plugin `view-list`. Its version goes up only when the plugin itself changes: new features raise the minor
version, fixes and translations the patch version.

## [1.1.1] – 2026-12-10 · Ovaro 0.8.0

### Changed

- Deleting the selected tasks asks first and can be taken back for 30 seconds, all at once.

## [1.1.0] – 2026-12-09 · Ovaro 0.6.0

### Added

- Sections have a drag handle: drag a section to another place in the project.
- In the split view, a task or section dragged from one project's List into the other's moves into that project.

## [1.0.1] – 2026-12-06 · Ovaro 0.2.0

### Changed

- Has its own icon on the Plugins page.

## [1.0.0] – 2026-12-01 · Ovaro 0.1.0

### Added

- "+" at the end of the header adds a field (from the library or new); the menu next to "Add task" adds a section or a
  milestone.
- Rows fade in; the arrows of sections and subtasks turn instead of jumping.
- The task count is a bubble in front of the section's name; completed tasks the filter hides show as "✓ 3" next to
  it (a click shows them), so "0" means really empty. Deleting a section asks first.
- Hovering the comment count shows the latest comment; a click opens the task's details.
- Tasks of a project or of My tasks as a list with sections and columns.
- Group, sort and filter; the choice is saved per project.
- Edit names, assignees and due dates in place, add tasks with Enter, drag rows between sections, and edit many tasks
  at once.
- Subtasks on all levels, indented per level with guide lines.
- Each row shows its number ("2.1" for a subtask), each section its number of tasks.
- Selected rows move to another project; drop a row onto the middle of another to make it a subtask, between rows to
  move it there (a subtask becomes a task again).
- Tooltips on the row's icons (subtasks, comments, likes, drag handle, number).
- A completed row slides out; comment counts are counted once per list, so long lists scroll smoothly.
- "Expand subtasks" / "Collapse subtasks" opens or closes the subtasks of all rows at once; the choice is saved
  with the view.
