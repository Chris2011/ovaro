# ADR-002: Package by feature

- **Status:** accepted
- **Date:** 2026-12-01 (taken over from Tonwerk, 2026-11-19)

## Context

Sorting `src/` by layer (`components/`, `composables/`, `views/`, `utils/`, `core/`) spreads one feature over up to
five folders, and files such as one big `registry.ts` or `appCommands.ts` mix several features. Ovaro's plugins
already work the other way: one folder per plugin with everything inside. Tonwerk, whose architecture Ovaro took
over, made the same move and kept it.

## Decision

1. `src/` is organised **by feature**. Each feature is one folder with everything that changes with it: view,
   components, composables, store, commands, repository, registry, pure helpers.
2. Core features: `app` (bootstrap), `shell`, `workspace`, `task`, `projects`, `people`, `commands`, `palette`,
   `plugin-host`, `settings`, `toast`, `tours`, `help`, `glossary`, `formats`, `pwa`.
3. `src/shared/` holds only generic code without a feature of its own: errors, events, UI contributions, persisted
   values, dates, i18n, the database table definitions and the `Ov*` UI library. It never imports a feature; the UI
   library imports nothing from the app.
4. Each feature registers its own commands (`registerTaskCommands`, `registerShellCommands` …) and sets itself up
   (`startSettings`, `startWorkspace`, `startFormats`, `startPlugins`); `app/startApp.ts` only wires them. The
   database file declares the tables; each feature owns the repository for its table.
5. `app/services.ts` (the running services) is separate from `app/startApp.ts`, so features can use the services
   without importing the bootstrap.
6. `test/unit/boundaries.test.ts` enforces the rules: shared imports no feature, features import no plugins,
   plugins import only `@/plugin-api` and `@/shared/ui`, no layer folders, no barrels inside features.

## Consequences

- A change to one feature touches one folder; finding all code of a feature is one directory listing.
- Features may import each other's files (`@/workspace/queries`); such dependencies are visible in the import path.
  When two features grow too entangled, that is a signal to rethink the boundary.
- Plugins and core follow the same structure, which makes moving a feature between core and plugin easy.
