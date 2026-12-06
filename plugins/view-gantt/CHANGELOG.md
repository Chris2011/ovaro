# Changelog

## [1.1.0] – 2026-12-06

### Changed

- An installable plugin now: it no longer comes with Ovaro. Install it from the plugin portal
  (<https://chris2011.github.io/ovaro/>) – copy its address and paste it under **More › Plugins › Install** – or from
  the list there. Your data of it stays in the workspace and shows again once it is installed.
- Has its own icon.

## [1.0.0] – 2026-12-01 · Ovaro 0.1.0

### Added

- The arrow of a task with subtasks turns when it opens or closes.
- Gantt view for projects: a table (name with subtask tree, assignee, start, due, duration, progress from
  subtasks) next to bars on a time axis with zoom (days, weeks, months, quarters) and a today line.
- Drag bars to move or resize them, draw dependencies by dragging from a bar's end onto another bar.
- Auto-shift: moving a task later first lists the tasks waiting for it with their current and new dates; "Move all"
  moves them by the same days in one undo step (core command `task.shift`), "Only this task" moves just the one.
- Find task: shows only tasks whose name (or a subtask's name) contains the text.
- Critical path: the chain of tasks that sets the project's end, outlined in red.
- Baselines: "Save baseline" freezes all start and due dates (command `view-gantt.saveBaseline`); "Baseline" shows
  them as grey lines under the bars.
- Print with a print-friendly layout.
