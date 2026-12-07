---
title: Project conventions
sources: [CLAUDE.md, MASTERPLAN.md, src/main.ts, src/app/startApp.ts, src/plugins/index.ts, test/unit/boundaries.test.ts, test/unit/translations.test.ts, scripts/bump.mjs]
updated: 2026-12-07
---

# Project conventions

## Where code belongs: package by feature

Code is grouped by **feature**, not by layer ([ADR-002](../adr/002-package-by-feature.md)). There are no `components/`, `composables/`, `views/`, `utils/` or `core/` folders.

| Folder                                                                           | Feature                                                                                                                                          |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/app/`                                                                       | Bootstrap: `startApp.ts` only wires (no logic), `services.ts` (`useServices`), `App.vue` (rail, sidebar, top bar, page, task pane), `styles.css` |
| `src/shell/`                                                                     | Rail, hub sidebar, top bar, Create menu, profile menu, corner items, logo, not-found page; the slots plugins fill (`slots.ts`)                   |
| `src/workspace/`                                                                 | Document model (`types.ts`), schema + migrations, store, server sync, commands, queries, task refs, domain events, `workspace` service       |
| `src/task/`                                                                      | Task pane, quick add, pickers and editors (assignee, due, tags, fields), activity feed, formulas                                                 |
| `src/projects/`                                                                  | Project page and header, view host, view toolbar, `useViewConfig`, My tasks page, project browser, blueprints, project "…" menu                  |
| `src/people/`                                                                    | People and team pages                                                                                                                            |
| `src/commands/`                                                                  | Command registry, patch undo history, keybindings (with Tab chords), UI command runner                                                           |
| `src/palette/`                                                                   | Command bar: dialog, items, prefixes, `fuzzyScore`                                                                                               |
| `src/plugin-host/`                                                               | Plugin manager, host, context, plugin storage, service registry, packages, plugins page                                                          |
| `src/settings/` `src/toast/` `src/tours/` `src/help/` `src/glossary/` `src/pwa/` | Settings, toasts, tours and guides, help dialog + search + FAQ, glossary registry, installed-app support                                         |
| `src/backend/`                                                                   | Where the data lives (ADR-010): backend interface, server and memory backends, sign-in page, account commands, upload of old browser data         |
| `server/`                                                                        | The Ovaro server: HTTP, sign-in (OIDC), PostgreSQL schema, workspaces as rows, change rules (`workspaceDoc.ts`), relay, webhooks                  |
| `src/formats/`                                                                   | File format registry, `data.import`/`data.export`, fragment merge (service `formats`)                                                            |
| `src/shared/`                                                                    | Generic code only: `errors`, `events`, `contributions`, `persisted`, `dates`, `i18n/`, `ui/` (the `Ov*` library)                                |
| `src/plugin-api.ts`                                                              | The public plugin API: re-exports only                                                                                                           |
| `src/plugins/builtin/<id>/`                                                      | Built-in plugins, one feature folder each, listed in `src/plugins/index.ts`                                                                      |
| `plugins/<id>/`                                                                  | Installable plugin packages (ADR-009): `package.json` with its `ovaro` field, the plugin in its `src/`, built by `scripts/build-plugins.mjs`     |

Rules:

- A new feature gets a new folder. A file goes into the folder of the feature that changes with it.
- `src/shared/` holds only what has no feature of its own; it never imports a feature. The UI library `src/shared/ui/` imports nothing from the app.
- Features may import each other's public files (`@/workspace/queries`); within a feature, import relatively.
- Built in only what every team needs from the first day; any other feature is a package in `plugins/<id>/` (ADR-009). Every plugin names an icon (`manifest.icon`, a name of `src/shared/ui/icons.ts`).
- Server first (ADR-010): data reaches the app only through `src/backend/` (`serverBackend`, `memoryBackend` for the demo and unit tests); nothing in IndexedDB or localStorage. A plugin keeps its own values with `ctx.storage` (per account on the server).
- What belongs together is one plugin: merge when two features share data or code or a team nearly always wants both; keep them apart when they ask for different rights or serve different people. A merged plugin keeps each part's i18n namespace, command ids and routes; the old id goes into `MERGED_INTO` (`src/plugin-host/mergedPlugins.ts`).
- Features never import plugins. Plugins import only `@/plugin-api` (`src/plugin-api.ts`) and `@/shared/ui` (packages also `vue-i18n` and `vue-router`, the app's own at run time); views get `ctx` as a prop (`src/plugins/builtin/example/ExampleView.vue`), never `useServices()`.
- Feature code must not import `src/app/startApp.ts`; use `src/app/services.ts`.

`test/unit/boundaries.test.ts` enforces these import rules.

## Barrel files

- Only at public boundaries: `src/shared/ui/index.ts` and `src/plugin-api.ts`. A barrel only re-exports.
- Everywhere else import the file directly (`@/commands/registry`). A plugin's `index.ts` is its entry point, not a barrel.
- Why: Vite loads the whole barrel per import in dev, barrels invite circular imports, a direct path shows where code lives.

## Names

- Components: PascalCase, multi-word. Library components start with `Ov` (`OvButton`).
- Composables `useThing`. Commands `area.verb`: `task.create`, `project.setViewConfig`, `nav.home`. Plugin ids lowercase with dashes; a plugin's commands, routes and i18n keys start with its id.
- Never "card" in your own class names or data attributes inside `class="…"`: `test/unit/uiLibrary.test.ts` reads it as the daisyUI `card` class (`board-card` fails). Say `tile` or `item`.

## Texts

- English first. Every visible text is an i18n key in `src/shared/i18n/en.json` or the plugin's own `i18n/en.json`; German sits next to it in `de.json`. Each part registers its own (`ctx.i18n.registerMessages('de', de)`); `languages` only picks the language. `test/unit/translations.test.ts` fails on missing or extra keys.
- vue-i18n reads `@` as a linked message: a literal `@` in a text crashes the render. Write `{'@'}` (`"{'@'}Erwähnt"` in `src/plugins/builtin/inbox/i18n/de.json`). The same holds for `{`, `}`, `|` and `$`.
- Errors: throw `AppError` with a code; the text lives under `errors.<code>`.
- Own words only: no texts, names, logos or icons of other products. The reference product is named only in `docs/research/`, in importer names and in the README's "Inspired by … – not affiliated with it" notice with the legal notice – never as a slogan or comparison.

## Versions and changelogs

- Every change raises versions with `npm run bump -- <plugin id or app>=<level>`, never by hand. New features `minor`, fixes and translations `patch`.
- Each built-in plugin has a manifest `version` and its own `CHANGELOG.md`; the root `CHANGELOG.md` has the version table and a row per plugin folder. `test/unit/versions.test.ts` keeps them in step.

## Hooks and checks

- husky + lint-staged before each commit (oxlint `--fix`, oxfmt on `src/`, `test/`, `scripts/` incl. Markdown, JSON, CSS); `.husky/pre-push` runs `npm run lint` and `npm run format:check`.
- Scripts take folders, never shell globs (Windows passes `*.ts` through literally; `test/unit/tooling.test.ts`).
- Never run lint-staged in a repository without a first commit: it resets partially staged files.

```bash
npm run lint && npm run format:check && npm run build && npm run test && npm run test:e2e && npm run wiki:lint
```

Then check the change in the browser at desktop width and at 375 px, and update status and log in `MASTERPLAN.md`.

## Language of the repository

Everything is English: code, comments, commits, UI source texts and all Markdown. `README.md` is for users; setup, structure and rules for developers go to `CONTRIBUTING.md`, which links here.
