---
title: Plugins
sources: [src/plugin-api.ts, src/plugin-host/host.ts, src/plugin-host/context.ts, src/plugin-host/serviceRegistry.ts, src/shell/slots.ts, src/projects/useViewConfig.ts, src/workspace/schedule.ts, src/formats/startFormats.ts, src/plugins/builtin/example/index.ts, src/plugins/builtin/home/index.ts, src/plugins/builtin/view-list/index.ts, src/plugins/builtin/guide/index.ts, docs/adr/001-core-vs-plugin.md, docs/adr/003-service-registry.md]
updated: 2026-12-02
---

# Plugins

## Start a plugin

1. Copy `src/plugins/builtin/example/` to `src/plugins/builtin/<id>/` (with `i18n/en.json`, `i18n/de.json`, `CHANGELOG.md`, version `1.0.0`).
2. Import only from `@/plugin-api` and `@/shared/ui`. Manifest: `id`, `name` and `description` as i18n keys, `version`, `apiVersion: API_VERSION`, `builtin: true` for shipped plugins, `package` (`planning`, `automation`, `strategy`, `knowledge`, `ai`, `developer`, `src/plugin-host/packages.ts`) when it belongs to a switchable group, `dependsOn` when it uses another plugin's service.
3. Register it in `src/plugins/index.ts` and add its row to the root `CHANGELOG.md`.

## Rules

- Register everything through `ctx`. The host disposes it all when the plugin is switched off or fails; never keep global listeners without a `Disposable`.
- Every visible feature is a plugin; the core only offers slots and services ([ADR-001](../adr/001-core-vs-plugin.md)).
- Change the workspace only through commands ([Workspace and commands](workspace.md)).
- Plugin state goes to `ctx.storage` or `persisted(ctx.storage, key, fallback)` from `@/plugin-api`, never `localStorage`. Data that belongs to the work (goals, rules) goes into the workspace document instead, so it is undoable, exported and imported.
- Texts: `ctx.i18n.registerMessages('en', en)` and `('de', de)`, keys below the plugin id; errors below `errors.<plugin-id>`.

## Shell slots

| Call                                                                                                 | Places                                                                                | Example                                  |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ---------------------------------------- |
| `ctx.ui.registerRoute({ path, component, props: { ctx }, meta: { hub } })`                           | a page; path starts with `/<plugin-id>` (`/home` for `home`)                          | `src/plugins/builtin/home/index.ts`      |
| `ctx.ui.registerNavItem({ id, hub, label, icon, to, order, badge? })`                                | sidebar entry of a hub: `work`, `workflow`, `strategy`, `knowledge`, `people`, `more` | `src/plugins/builtin/example/index.ts`   |
| `ctx.ui.registerProjectView({ kind, label, icon, component, props: { ctx }, myTasks?, portfolio? })` | a tab of the project header, URL `/projects/<id>/<kind>`; component gets `project`    | `src/plugins/builtin/view-list/index.ts` |
| `ctx.ui.registerTaskSection({ id, component, order })`                                               | a block in the task pane; component gets `task`                                       | –                                        |
| `ctx.ui.registerCreateItem({ id, label, icon, command })`                                            | an entry of the top bar's Create menu                                                 | –                                        |
| `ctx.ui.registerProjectMenuItem({ id, label, icon, command })`                                       | the project's "…" menu; command gets `{ id, projectId }`                              | –                                        |
| `ctx.ui.registerLinkSource({ id, prefix, find, empty })` | what `#<prefix>` offers to link in descriptions and comments | `plugins/issue-sync/src/index.ts` |
| `ctx.ui.registerProjectSource({ id, apps, to, connected, sync, turnOn })` | a sync plugin: does a project with this `source.app` really sync right now? Everything that says "synced" asks `projectSync`, never `source.paused` | `plugins/asana-sync/src/index.ts` |
| `ctx.ui.registerSettingsSection`, `ctx.ui.registerCornerItem`                                        | settings page; bottom-right corner (Ovi)                                              | `src/plugins/builtin/guide/index.ts`     |

- Settings sections and corner items take a component wrapped in `defineAsyncComponent(() => import(…))`; a bare `() => import()` works only for routes.
- `ctx.ui.openTask(id)` opens the task pane (`?task=<id>` in the URL); `ctx.ui.navigate(path)` opens a page.
- Views reuse the core task widgets from `@/plugin-api` instead of building their own: `AssigneePicker`, `DuePicker`, `DueLabel`, `FieldEditor`, `TagPicker`, `MentionTextarea`, `ActivityFeed`, `ViewToolbar`. They read the workspace and run commands themselves.
- A view's saved settings (group, sort, filter, hidden fields): `useViewConfig(ctx, () => project, kind, defaults)` gives `config` and `update`, which runs `project.setViewConfig` (`src/plugins/builtin/view-list/ListView.vue`).

## Services

The plugin API knows no service ([ADR-003](../adr/003-service-registry.md)); `ctx.services.get(id)` finds one, `ctx.services.provide(id, impl, { forPlugin })` offers one. The provider declares `declare module '@/plugin-api' { interface ServiceMap { <id>: <Type> } }` next to its code.

| Service     | From                                        | What                                                              |
| ----------- | ------------------------------------------- | ----------------------------------------------------------------- |
| `workspace` | `src/workspace/workspaceService.ts`         | `get()`, `mutate(fn)` – only inside an undoable command           |
| `formats`   | `src/formats/startFormats.ts`               | file formats for import/export                                    |
| `settings`  | `src/settings/startSettings.ts`             | `mode()` – simple or pro, reactive                                |
| `tours`     | `src/tours/startTours.ts`                   | `register`, `start`, `forPage`                                    |
| `home`      | `src/plugins/builtin/home/index.ts`         | `registerWidget({ id, title, component, size })` on the Home page |
| `ai`        | `src/plugins/builtin/ai-assistant/index.ts` | `ready()`, `complete(prompt)` – the user's local model            |

- A service that takes registrations from other plugins wraps them in `track(…)` inside `forPlugin`, so they go away with the plugin that made them (the `home` service).
- A service from another plugin needs that plugin in `dependsOn`; handle `service.missing` when it is optional.

## File formats

- `ctx.services.get('formats').register({ id, name, extensions, scopes, read?, write? })`. `read` returns `{ kind: 'workspace', workspace }` (a backup) or `{ kind: 'fragment', fragment }` with **new ids**; the core checks a workspace with `migrateWorkspace` before use.
- The core commands `data.import` (file picker, a fragment goes into the open workspace through `workspace.importFragment`, a backup becomes a new workspace) and `data.export` (workspace or one project) work for every format (`src/formats/startFormats.ts`, merge in `src/formats/mergeFragment.ts`).

## Help, tours, Ovi

- Tours: `ctx.services.get('tours').register({ id, route, steps: [{ target: '[data-tour="…"]', title, text }] })`; guides (how-tos across pages): `ctx.help.registerGuide`; FAQ: `ctx.help.registerFaq`. All feed `ctx.help.search(question)`, which the AI uses as sources.
- A command with `category: 'help'` shows as a button in the help dialog.
- Ovi (`guide`) helps, never takes over: one small bubble at a time, every suggestion has "Not now" (gone for today) and "Don't show again" (`dismiss(suggestion, forever)` in `src/plugins/builtin/guide/guide.ts`), chattiness `quiet`/`normal`/`chatty`, and an off switch. Never open dialogs, change data or move focus on his own; changes happen only after the user's click, through commands.
- `ctx.ui.page()` (open page) and `ctx.ui.onToast` (every toast) are for help on request, never to pop up uninvited.

## Extending the plugin API

New groups in `PluginContext` only for new kinds of shell extension points, not for services. Types a plugin needs are exported from `src/plugin-api.ts`; a breaking change raises `API_VERSION`, and the host refuses plugins built for a newer one (`src/plugin-host/host.ts`).

Logic two plugins need (the auto-shift of the Timeline and the Gantt) moves to the core and goes out through the plugin API (`shiftPlan`, `ShiftDialog`, command `task.shift`); plugins never import each other. A view that needs its own controls in the shared toolbar puts them into `ViewToolbar`'s default slot.
