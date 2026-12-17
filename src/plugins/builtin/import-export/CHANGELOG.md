# Changelog

## [1.0.2] – 2026-12-10 · Ovaro 0.9.0

### Changed

- A backup holds the attached files, which lie in the server's file storage now – up to 200 MB together.

## [1.0.1] – 2026-12-08 · Ovaro 0.5.0

### Changed

- A JSON file of another kind (e.g. an Asana backup) is no longer called damaged: Ovaro says which kind it is and that
  a plugin under **More › Plugins › Available** opens it. A format that knows a file by its content reads it, whichever
  import button was used.

## [1.0.0] – 2026-12-07 · Ovaro 0.3.0

### Added

- One plugin for import and export: CSV and JSON of a project and the backup of a workspace (`.ovaro`), which were the
  plugins `format-csv`, `format-json` and `format-ovaro` up to 1.0.1. Nothing changes in how they work.
