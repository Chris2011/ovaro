# Changelog

## [1.3.0] – 2026-12-10

### Added

- Files chosen in a form are attached to its task (Ovaro 0.9.0 and later). Before, only their names were kept.

## [1.2.0] – 2026-12-07

### Changed

- Holds the Workflow tab now (it was the plugin `view-workflow` up to 1.1.0): **Forms and workflow** in one plugin.
  Installing it replaces the Workflow view plugin.

## [1.1.0] – 2026-12-06

### Changed

- An installable plugin now: it no longer comes with Ovaro. Install it from the plugin portal
  (<https://chris2011.github.io/ovaro/>) – copy its address and paste it under **More › Plugins › Install** – or from
  the list there. Your data of it stays in the workspace and shows again once it is installed.
- Has its own icon.

## [1.0.0] – 2026-12-01 · Ovaro 0.1.0

### Added

- A submitted form is a domain event (`form.submitted`) every plugin hears.
- Form builder: questions of every kind, required, help text, options, branching, order, mapping to task name, description or custom fields, target section, default assignee, open/closed.
- Fill-in page `/forms/<id>` with a thank-you screen and "Submit another"; each submission becomes a task.
- Forms page and the project menu entry "Forms".
