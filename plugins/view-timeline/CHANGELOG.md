# Changelog

## [1.2.0] – 2026-12-07

### Changed

- Holds the Gantt view now (it was the plugin `view-gantt` up to 1.1.0): **Timeline and Gantt** in one plugin, with one
  time axis for both. Installing it replaces the Gantt view plugin; nothing else changes.

## [1.1.0] – 2026-12-06

### Changed

- An installable plugin now: it no longer comes with Ovaro. Install it from the plugin portal
  (<https://chris2011.github.io/ovaro/>) – copy its address and paste it under **More › Plugins › Install** – or from
  the list there. Your data of it stays in the workspace and shows again once it is installed.
- Has its own icon.

## [1.0.0] – 2026-12-01 · Ovaro 0.1.0

### Added

- Timeline view for projects: task names grouped by section (collapsible) next to a time axis.
- Zoom by days, weeks, months or quarters; a today line.
- Bars from start to due date; milestones as diamonds.
- Drag a bar to move it, drag its edges to change start or due; Alt + arrow keys do the same.
- Drag from the dot at a bar's end onto another bar to make that task wait for it; dependency arrows, red when a
  task starts before its blocker is due.
- Drawer with unscheduled tasks and a "Schedule" button.
- Colour bars by project, assignee or a single-select field.
- Moving a task later asks first when other tasks wait for it: move them along, only this task, or cancel.
- Find task: shows only tasks whose name contains the text.
- Section names of new projects show translated ("Untitled section").
