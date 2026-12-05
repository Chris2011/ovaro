# ADR-001: Small core, features as plugins

- **Status:** accepted
- **Date:** 2026-12-01 (taken over from Tonwerk, 2026-11-14)

## Context

Ovaro aims at feature parity with the leading work-management tools: tasks, projects, many views (List, Board,
Calendar, Timeline, Gantt, Workload, Dashboard), inbox, goals, portfolios, reporting, rules, forms, templates, pages,
import/export and AI. Without a clear boundary this grows into a monolith in which every feature knows every other.

## Decision

1. The **core** provides only infrastructure: the workspace document with its commands, queries and domain events,
   commands + undo + keybindings, the command bar, the shell with its slots (rail, hub sidebars, top bar, Create
   menu, task pane, project page), settings, toasts, tours, help, the format registry, storage and the plugin host.
   Since ADR-002 the core is organised by feature (one folder per core feature in `src/`).
2. **Every visible feature that a user could do without is a plugin** (`src/plugins/builtin/<id>/`): Home, the
   project views, inbox, goals, rules, file formats, the AI assistant, Ovi. Core plugins use the same API
   (`PluginContext` from `src/plugin-api.ts`) as community plugins.
3. Plugins register everything through the context (routes, nav items, project views, task pane sections, Create
   menu entries, commands, services). Every registration returns a `Disposable` that the host cleans up when the
   plugin is switched off or fails.
4. Plugins change the workspace **only through commands**. Undoable commands run in a snapshot transaction
   (`History.transact`), so undo works without any effort from the plugin (ADR-004).
5. A plugin error sets only that plugin to `error`. The app keeps running.
6. `API_VERSION` (currently 1) is raised on incompatible changes to `PluginContext`. Plugins with a higher
   `apiVersion` are refused.

## Consequences

- Features can be switched on and off one by one, or by package (`planning`, `automation`, `strategy`, `knowledge`,
  `ai`, `developer`), on the plugins page `/plugins`.
- The core offers widgets that several views need (assignee and due pickers, field editor, view toolbar) through the
  plugin API, so views stay small and look alike.
- Plugin data that belongs to the work (goals, rules, forms) lives in the workspace document, so it is undoable,
  exported and imported with the rest.
