# Changelog – Team sync

The plugin `team-sync`. Its version goes up only when the plugin itself changes: new features raise the minor
version, fixes and translations the patch version.

## [1.0.1] – 2026-12-06 · Ovaro 0.2.0

### Changed

- Has its own icon on the Plugins page.

## [1.0.0] – 2026-12-03 · Ovaro 0.1.0

### Added

- Work in one workspace from several devices through your own sync server (`npm run sync-server`): upload with the
  admin token, one invite code per person, join with a code. Own changes go to the server (kept while offline),
  others' come in live; where someone else changed a value first, their value wins and you are told.
