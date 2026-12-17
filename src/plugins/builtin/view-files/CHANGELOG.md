# Changelog

## [1.1.0] – 2026-12-10 · Ovaro 0.9.0

### Added

- Files of any kind up to 1 GB: they are uploaded to the server's file storage, with a progress bar, instead of being
  written into the workspace (at most 2 MB). Videos show their first picture; the Files tab filters by them.
- A button of its own to download a file; the other one opens it.

## [1.0.1] – 2026-12-06 · Ovaro 0.2.0

### Changed

- Has its own icon on the Plugins page.

## [1.0.0] – 2026-12-01 · Ovaro 0.1.0

### Added

- Proofing: notes pinned to spots of an image; each note is a subtask of the task.
- Attachments section in the task pane: attach files up to 2 MB (kept as data URLs) or web links; download, open
  and remove them.
- Files tab of a project: every attachment of its tasks as a grid with image previews, filtered by images,
  documents or links; a click opens the task.
- Commands `attachment.add` and `attachment.remove`.
