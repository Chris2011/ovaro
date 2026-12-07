# Changelog

## [1.2.1] – 2026-12-07

### Changed

- Budgets and rates are kept with your account (on the Ovaro server), the hint says so.

## [1.2.0] – 2026-12-07

### Changed

- Holds the Pomodoro timer now (it was the plugin `pomodoro` up to 1.0.0): 25 minutes of focus, 5 of break, in the
  corner. Installing it replaces the Pomodoro plugin.

## [1.1.0] – 2026-12-06

### Changed

- An installable plugin now: it no longer comes with Ovaro. Install it from the plugin portal
  (<https://chris2011.github.io/ovaro/>) – copy its address and paste it under **More › Plugins › Install** – or from
  the list there. Your data of it stays in the workspace and shows again once it is installed.
- Has its own icon.

## [1.0.0] – 2026-12-01 · Ovaro 0.1.0

### Added

- Timesheet approvals: hand in a week (locked), approve it or send it back with a note; timesheets live in the
  workspace now (weeks handed in by older versions move there once).
- Task pane section: estimate, time spent, start / stop timer and time entries (add, edit, delete).
- Timesheet: my week per task and day, totals, submit and reopen a week.
- Budgets & rates: budget hours and hourly rate per project with spent against budget.
- Commands `time.add`, `time.update`, `time.delete`.
