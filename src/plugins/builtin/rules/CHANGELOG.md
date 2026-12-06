# Changelog

## [1.0.1] – 2026-12-06 · Ovaro 0.2.0

### Changed

- Has its own icon on the Plugins page.

## [1.0.0] – 2026-12-01 · Ovaro 0.1.0

### Added

- “Otherwise” actions run when the trigger happens but a check fails. The project's rules show in its Customize panel.
- Rules engine on domain events: task added, moved to a section, completed, marked incomplete, assignee, due date, field (optionally one option), tag, comment, approval and form-submitted triggers.
- Time-based triggers (overdue, due soon in N days, schedule), checked on start and every 5 minutes.
- Conditions and up to 20 actions per rule, incl. round-robin assignee, relative due dates, subtasks, task templates, notifications and an AI action.
- Loop guard (depth 3, each rule once per chain), one undo step and a log entry per run.
- Rule builder dialog, rule gallery with 8 presets, the Automations page and the project menu entry "Rules".
