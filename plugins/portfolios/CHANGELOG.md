# Changelog

## [1.1.0] – 2026-12-06

### Changed

- An installable plugin now: it no longer comes with Ovaro. Install it from the plugin portal
  (<https://chris2011.github.io/ovaro/>) – copy its address and paste it under **More › Plugins › Install** – or from
  the list there. Your data of it stays in the workspace and shows again once it is installed.
- Has its own icon.

## [1.0.0] – 2026-12-01 · Ovaro 0.1.0

### Added

- Field values of the rows live in the workspace (undoable, in backups); values of older versions move there once.
- Portfolio list and portfolio page with List, Timeline, Workload, Dashboard and Progress tabs.
- List: status, progress, owner, start – due, task counts and field values per project or nested portfolio; add, remove and reorder.
- Timeline with project bars and milestone diamonds; status updates for portfolios.
- Commands `portfolio.create`, `portfolio.update`, `portfolio.delete`, `portfolio.addItem`, `portfolio.removeItem`, `portfolio.setStatus`.
