# Changelog

## [1.2.0] – 2026-12-07

### Changed

- Holds portfolios now (they were the plugin `portfolios` up to 1.1.0): **Goals and portfolios** in one plugin.
  Installing it replaces the Portfolios plugin; your portfolios stay.

## [1.1.0] – 2026-12-06

### Changed

- An installable plugin now: it no longer comes with Ovaro. Install it from the plugin portal
  (<https://chris2011.github.io/ovaro/>) – copy its address and paste it under **More › Plugins › Install** – or from
  the list there. Your data of it stays in the workspace and shows again once it is installed.
- Has its own icon.

## [1.0.0] – 2026-12-01 · Ovaro 0.1.0

### Added

- Company, team and my goals as a list (sub-goals indented) or a strategy map with SVG connectors.
- Goal page: owner, time period, team, parent, description, metric (initial / current / target, unit), progress bar and status.
- Progress from the goal itself, its sub-goals (weighted), its projects or their tasks; supporting projects and portfolios.
- Status updates and comments on goals; "Goals" widget on Home; "Goal" in the Create menu.
- Commands `goal.create`, `goal.update`, `goal.delete`, `goal.setProgress`, `goal.setStatus`, `goal.link`.
