# Changelog

## [1.0.1] – 2026-12-06 · Ovaro 0.2.0

### Changed

- Has its own icon on the Plugins page.

## [1.0.0] – 2026-12-01 · Ovaro 0.1.0

### Added

- Export a project as CSV (project menu > Export CSV): task ID, name, section, assignee and email, dates (ISO),
  completion, tags, notes, parent task, blocked by and every custom field.
- Import CSV (project menu or command palette): map each column to a task field, a new or existing custom field or
  nothing, preview the first rows, import into a new or an existing project. Reads `,`, `;` and tab separated files,
  quoted fields with line breaks, and ISO, US (`MM/DD/YYYY`) and German (`DD.MM.YYYY`) dates.
