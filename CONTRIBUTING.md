# Contributing to Ovaro

Thanks for helping! This page is for developers. What Ovaro is and how to use it is in the [README](README.md); the
plan and the progress are in [MASTERPLAN.md](MASTERPLAN.md).

## Setup

Requirements: Node.js 22.18+ (the Ovaro server runs its TypeScript files directly), Docker (for PostgreSQL), Git, a
current Chrome (for the browser tests).

```bash
npm install
npm run dev              # the demo on http://localhost:5290 – no server, no sign-in, nothing is stored
npm run dev:mine         # your own Ovaro on http://localhost:5291 – with data that stays (needs Docker)
```

`npm run dev` is the demo, locally: the sample workspace in memory, every plugin built in, the AI proxy and the remote
API on. Nothing is stored – a reload starts again. Good for working on the UI and for showing Ovaro to people.

`npm run dev:mine` is for your own work (`scripts/dev-mine.mjs`): one command starts a database of its own in Docker
(volume `ovaro-mine_db`), the Ovaro server and the app, and signs you in as your Git user. Every plugin of the repository
is there, Asana sync too. Tasks, tokens and links of a sync stay; attached files lie in `files-mine/`. It listens on this
computer only and runs beside the demo. To start all over:
`docker compose -p ovaro-mine -f compose.dev.yaml down -v` deletes everything in it.

To work like production – with the Ovaro server, PostgreSQL and the sign-in:

```bash
npm run db               # PostgreSQL in Docker on localhost:5432, with the databases ovaro and ovaro_test
cp .env.example .env     # its development values work as they are
npm run server           # the Ovaro server on port 8787 (reads .env)
npm run dev:server       # in a second terminal: the app (Vite) on port 5290
```

Then open <http://localhost:5290> and sign in with any e-mail address (the development sign-in, `OVARO_DEV_LOGIN=1`
in `.env`; Google or another provider only when its values are set). The dev server passes `/api`, `/auth` and
`/hooks` on to the Ovaro server; `OVARO_SERVER_URL` points it elsewhere. `npm install` also activates the git hooks
(see below).

| Command                                         | Purpose                                                                                                         |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                   | Local demo: sample workspace in memory, no server, no sign-in (with the remote API and the AI proxy)            |
| `npm run dev:mine` | Your own Ovaro on port 5291: database, server and app in one, data that stays, every plugin |
| `npm run dev:server`                            | Development server against the Ovaro server, with sign-in (like production); needs `npm run server`             |
| `npm run server`                                | The Ovaro server on port 8787 – API, sign-in, data; reads `.env` (see Ovaro server)                             |
| `npm run db`                                    | PostgreSQL for development and tests in Docker (`compose.dev.yaml`, localhost:5432)                             |
| `npm run build`                                 | Type check + production build in `dist/`                                                                        |
| `npm run preview`                               | Serves the production build                                                                                     |
| `npm run typecheck`                             | Type check only (`vue-tsc`)                                                                                     |
| `npm run test` / `npm run test:watch`           | Unit tests (Vitest, happy-dom, the memory backend; the HTTP server test needs PostgreSQL, see Tests)            |
| `npm run test:e2e`                              | Browser tests (Playwright with the Ovaro server and PostgreSQL, uses the installed Google Chrome; see Tests)    |
| `npm run lint` / `npm run lint:fix`             | oxlint on `src`, `test`, `scripts`, `server`, `portal/src`, `plugins`                                           |
| `npm run format` / `npm run format:check`       | oxfmt on the same folders                                                                                       |
| `npm run wiki:lint`                             | Checks the LLM wiki (links, named files, page headers, index)                                                   |
| `npm run bump -- <name>=<level>`                | Raises the versions of the app and of the plugins a change touches, with their changelogs (see Releases)        |
| `npm run storybook` / `npm run build-storybook` | Storybook of the `Ov*` UI library on port 6026 / static build                                                   |
| `npm run screenshots`                           | The pictures of the README, the wiki and the plugins in `docs/screenshots/` (needs PostgreSQL; see Screenshots) |
| `npm run plugins:build`                         | Builds the installable plugin packages of `plugins/` into `public/plugins/` (see plugins/README.md)             |
| `npm run portal` / `npm run portal:build`       | The plugin portal on port 5296 / its build in `dist-portal/` (see Plugin portal)                                |
| `npx vite build --mode demo`                    | The demo of GitHub Pages (see Demo); `BASE_PATH=/ovaro/demo/` for its address there                             |
| `npm run desktop` / `npm run desktop:build`     | The desktop app (Tauri) / its installers (see Desktop app)                                 |

## Structure: package by feature

Code is grouped by **feature**, not by layer ([ADR-002](docs/adr/002-package-by-feature.md)). Everything a feature
needs – view, components, composables, store, commands, repository – lives in one folder.

```
src/
├─ app/            bootstrap: startApp.ts (only wires the features), services.ts, App.vue, styles.css
├─ shell/          rail, hub sidebars, top bar, Create menu, profile menu, corner items, logo; slots for plugins
├─ backend/        where the data lives: the Backend interface, serverBackend, memoryBackend (demo, unit tests),
│                  sign-in page, account commands (sign out), upload of old browser data (localData.ts)
├─ workspace/      document model, schema + migrations, store (patch undo), server sync (serverSync.ts, SyncState.vue),
│                  commands, queries, task numbers and links (taskRefs.ts), domain events, the `workspace` service
├─ task/           task pane, quick add, pickers (assignee, due, tags), field editor, activity feed, formulas
├─ projects/       project page and header, view host, view toolbar, useViewConfig, My tasks, project browser
├─ people/         people and team pages
├─ commands/       command registry, undo history, keybindings with Tab chords, UI command runner
├─ palette/        command bar (prefixes > @ # /, fuzzy search, quick create)
├─ plugin-host/    plugin manager, host, context, plugin storage, service registry, packages, plugins page
├─ formats/        file format registry, data.import / data.export, fragment merge (service `formats`)
├─ settings/       settings store, commands, page, sections from plugins
├─ tours/ help/ glossary/ toast/ pwa/
├─ shared/         generic code only: errors, events, contributions, persisted, dates, i18n/, ui/ (the Ov* library)
├─ plugin-api.ts   the public plugin API – the only app module plugins import
├─ plugins/index.ts         the list of built-in plugins, in activation order
├─ plugins/demo.ts          the plugins of the demo (built-in ones and showcase packages)
├─ plugins/builtin/<id>/    one folder per plugin: index.ts (manifest with version), i18n/, CHANGELOG.md,
│                           README.md where the plugin shows something
├─ demo/           the demo on the web: its sample workspace, its corner badge
└─ main.ts         core routes and start
test/unit/         Vitest (setup in test/setup.ts)
test/e2e/          Playwright (fixtures.ts: every test signs in as a new account)
test/screenshots/  the screenshot run (with the demo's sample workspace, src/demo/sampleWorkspace.ts)
server/            the Ovaro server: main.ts (routes), auth.ts (sign-in), db.ts (PostgreSQL schema), workspaces.ts,
                   workspaceDoc.ts (who may change what, task numbers), files.ts and storage.ts (attached files,
                   ADR-011), relay.ts
portal/            the plugin portal (a page of its own, built with the app's tools)
plugins/           installable plugin packages (guide: plugins/README.md), built into public/plugins/ – the
                   features outside the core (ADR-009)
src-tauri/         the desktop app (a window onto an Ovaro server)
.github/workflows/ CI (checks, browser tests), Release (web zip, Docker image), Plugin release,
                   Pages (plugin portal, plugins, demo)
.storybook/        Storybook config; stories live next to their component (src/shared/ui/*.stories.ts)
docs/adr/          architecture decisions
docs/llm-wiki/     code rules (for people and AI agents)
docs/research/     feature research (names the reference product, like the README's notice and the legal notice)
docs/wiki/         user documentation (the README links its pages), credits-and-legal.md
docs/screenshots/  pictures of the README, the wiki, the plugins' READMEs and the portal (npm run screenshots)
scripts/           bump.mjs, build-plugins.mjs (the packages), plugin-catalog.mjs (the portal's data)
docker/            test-db.sql (makes the database ovaro_test for `npm run db`)
```

Core and plugins: the core provides the workspace, commands, shell slots and services; every feature a user sees
and could do without is a plugin ([ADR-001](docs/adr/001-core-vs-plugin.md)). The data model is one JSON document per
workspace with patch undo ([ADR-004](docs/adr/004-workspace-document.md), [ADR-006](docs/adr/006-patch-undo.md)). It lives on the Ovaro server
in PostgreSQL; the app sends each step as patches and gets the changes of others live
([ADR-010](docs/adr/010-server-first.md)). Nothing is stored in the browser.

## Rules

The rules live in the wiki, one topic per page: [docs/llm-wiki/](docs/llm-wiki/README.md). The most important ones:

- **Separation of concerns, always.** `src/app/startApp.ts` only wires; each feature sets itself up and registers
  its own commands.
- **Package by feature.** No `components/`, `composables/`, `views/`, `utils/` or `core/` folders. `src/shared/`
  imports no feature; plugins import only `@/plugin-api` and `@/shared/ui`.
- **Everything is a command.** Every workspace change is an undoable command with JSON-schema `params` and an
  English `description` – the AI assistant and the remote API use them. Plugins write only through
  `ctx.services.get('workspace').mutate(…)` inside their commands.
- **UI from the `Ov*` library** (`src/shared/ui/`) and daisyUI theme colours; label colours through `bgOf`/`chipOf`.
  No raw `<button>`/`<input>` and no daisyUI classes outside the library – not even in your own class names
  (`board-card` fails the guard test).
- **English first.** Every visible text is an i18n key in `en.json` with its German `de.json` next to it. Write a
  literal `@` as `{'@'}`. All Markdown in the repository is English.
- **Own brand.** No names, logos, icons, screenshots or texts of other products.
- **Errors are values.** Commands throw `AppError` with a code; the text lives under `errors.<code>`.
- **Accessibility:** native elements, labels, visible focus, never colour alone, everything by keyboard.

Guard tests enforce several of these: `test/unit/boundaries.test.ts`, `test/unit/uiLibrary.test.ts`,
`test/unit/translations.test.ts`, `test/unit/versions.test.ts`.

## Writing a plugin

Built in or installable? A plugin is built in only when every team needs it from the first day, or the app needs it
to work (Home, Inbox, the basic views, rules, templates, import and export – [ADR-009](docs/adr/009-lean-core.md)).
Everything else is an installable package in `plugins/<id>/` – see [plugins/README.md](plugins/README.md). A built-in
one: copy `src/plugins/builtin/example/`, then:

```ts
import { API_VERSION, type Plugin } from '@/plugin-api';
import en from './i18n/en.json';
import de from './i18n/de.json';

export const myPlugin: Plugin = {
  manifest: { id: 'my-plugin', name: 'my-plugin.name', version: '1.0.0', apiVersion: API_VERSION },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    ctx.commands.register({
      id: 'my-plugin.addToday',
      title: 'my-plugin.addToday',
      undoable: true,
      description: 'Creates a task due today in My tasks and returns its id.',
      params: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
      run: async (p: { name: string }) => {
        const r = await ctx.commands.execute<string>('task.create', {
          name: p.name,
          assigneeId: ctx.workspace.get().meId,
          dueOn: new Date().toISOString().slice(0, 10),
        });
        return r.ok ? r.value : undefined;
      },
    });
    ctx.ui.registerRoute({ path: '/my-plugin', component: () => import('./MyView.vue'), props: { ctx } });
    ctx.ui.registerNavItem({ id: 'page', hub: 'more', label: 'my-plugin.name', icon: 'plugin', to: '/my-plugin' });
  },
};
```

Register it in `src/plugins/index.ts`, give it a `CHANGELOG.md` and a row in the root [CHANGELOG.md](CHANGELOG.md).
Everything a plugin registers is removed automatically when it is switched off. Shell slots (project views, task pane
sections, Create menu, project menu), services (`home`, `formats`, `workspace`, `ai`) and the core task widgets:
[Plugins](docs/llm-wiki/plugins-and-commands.md) and [Workspace and commands](docs/llm-wiki/workspace.md).

### Installable plugins

Plugins that do not ship with Ovaro are packages in `plugins/<id>/` – the guide is **[plugins/README.md](plugins/README.md)**.
`scripts/build-plugins.mjs` (`npm run plugins:build`; `npm run dev`, `npm run build` and the test servers run it
first) builds each into `public/plugins/<id>/` (`manifest.json` from its `package.json`, `plugin.js` as one ES module)
and writes `public/plugins/catalog.json` – all generated, not in git. `vue`, `@/plugin-api` and `@/shared/ui` become
the app's own at run time (`globalThis.Ovaro`, set in `src/plugin-host/externalPlugins.ts`). Installing reads
`manifest.json` first and checks the code against it (`src/plugin-host/pluginPackage.ts`). Packages are released on
their own by the workflow **Plugin release** (tag `<id>-v<version>`, when their `CHANGELOG.md` section has a date).

## Before you open a pull request

```bash
npm run lint && npm run format:check && npm run build && npm run test && npm run test:e2e && npm run wiki:lint
```

The tests need PostgreSQL: start it with `npm run db` first (see Tests).

Two git hooks keep it so: before a commit, lint-staged fixes and formats the staged files (code, Markdown, JSON, CSS);
before a push, `npm run lint` and `npm run format:check` run.

Check UI changes in the browser at desktop width and at 375 px. Update the status and log in `MASTERPLAN.md`; record a
learned rule in the wiki and in `docs/llm-wiki/log.md`.

- **Pre-commit hook:** husky runs lint-staged (oxlint `--fix` + oxfmt) on the staged files. It checks the staged
  version, so stage your latest changes. Never run lint-staged in a repository without a first commit – it cannot
  back up unstaged changes there.
- **Commits:** [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `refactor:` …).
- **Licences:** Ovaro is Apache-2.0 ([LICENSE](LICENSE)). A new runtime library or a bundled asset (font, image) goes
  into [NOTICE](NOTICE) and the [credits](docs/wiki/credits-and-legal.md). Only licences compatible with Apache-2.0;
  no code from GPL/AGPL projects. A plugin that bundles a library gets its own hand-written `THIRD-PARTY-NOTICES.md`.
- **Other products:** feature parity is fine; their names, logos, icons, screenshots, colours and texts are not. The
  reference product is named only in `docs/research/`, in importer names and in the README's "Inspired by … – not
  affiliated with it" notice with its legal notice – never as a slogan or comparison.
- **Architecture decisions:** a short ADR in `docs/adr/`.

## Ovaro server

`npm run server` starts the Ovaro server (`server/`, Node 22 with `pg` and `jose`; [ADR-010](docs/adr/010-server-first.md))
on port 8787. It reads `.env` (copy `.env.example`; every value is explained in
[Server and accounts](docs/wiki/server.md)), migrates the database at the start (`server/db.ts`) and, in production,
serves the built app from `OVARO_STATIC` (default `dist/`). Its routes are listed at the top of `server/main.ts`.

- **Sign-in** (`server/auth.ts`): OpenID Connect – Google (`OVARO_GOOGLE_*`) or any provider (`OVARO_OIDC_*`), with
  the redirect URI `<OVARO_PUBLIC_URL>/auth/callback/google` or `/oidc`. `OVARO_DEV_LOGIN=1` adds a sign-in with any
  address – development and tests only. Changing API calls need the header `X-Ovaro: 1`.
- **Data** (`server/workspaces.ts`, `server/workspaceDoc.ts`): a workspace is one row per record plus its root values.
  The app sends patches (`POST /api/workspaces/:id/changes`); the server applies each only where the value is still
  the one the app saw, checks the role (admin, member, guest), numbers new tasks and sends the change live to the
  other windows (`GET /api/workspaces/:id/events`, Server-Sent Events). An account sees a workspace when its e-mail
  address is a person of it.
- **The app's side** is `src/backend/`: the `Backend` interface, `serverBackend` (the Ovaro server) and `memoryBackend`
  (the demo and the unit tests, same rules in memory). `src/workspace/serverSync.ts` sends the patches and takes the
  changes of others; `src/backend/localData.ts` offers to upload workspaces an old browser still holds (deleting the
  browser copy is a second, separate command).
- **Relay and webhooks** (ADR-008): `POST /api/relay` calls ticket services that refuse browsers (Jira Cloud) for a
  signed-in account – only https `*.atlassian.net` and the hosts in `OVARO_RELAY_HOSTS` (`server/relay.ts`).
  `POST /hooks/<key>` takes webhooks (no session, the key is the secret) and signals the browsers listening at
  `/api/hooks/<key>/events`; it stores nothing and passes on no content. The service must reach the server, so
  webhooks need a public address.

## Tests

Unit tests run without a server: code that stores something takes a `Backend`, and tests pass the memory one. The
HTTP part of `test/unit/server.test.ts` runs only with `OVARO_TEST_DATABASE_URL` set, e.g.
`postgres://ovaro:ovaro@localhost:5432/ovaro_test` (the database `npm run db` makes). The browser tests and the
screenshot run build the app and start the Ovaro server themselves; they need PostgreSQL at `OVARO_TEST_DATABASE_URL`
(default `postgres://ovaro:ovaro@localhost:5432/ovaro_test`). Every browser test signs in as a new account
(`test/e2e/fixtures.ts`), so tests share the database but not their data. CI runs PostgreSQL as a service.

## Screenshots

`npm run screenshots` builds the app, starts the Ovaro server (PostgreSQL at `OVARO_TEST_DATABASE_URL`, see Tests),
installs the plugin packages it shows, opens the sample workspace of
`src/demo/sampleWorkspace.ts` (a made-up team with
four projects, goals and a portfolio – dates around today) as a backup and photographs page after page into
`docs/screenshots/` (`playwright.screenshots.config.ts`, light theme, English, 1280 × 800; one dark and one phone
picture). Run it after a visible change and commit the pictures that changed. A plugin's README starts with its
picture (`![Name](../../../../docs/screenshots/<name>.png)`, from a package `../../docs/screenshots/<name>.png`); the
plugin portal takes it from there.

## Plugin portal

`portal/` is the plugin portal – the start page of GitHub Pages: the installable plugins of
`public/plugins/catalog.json`, each with its icon, picture, README, rights and a **Copy address** button (the
address Ovaro installs it from: `plugins/<id>/` beside the portal). With `?app=<url>` the button opens that Ovaro's
Plugins page with the address filled in instead (`/plugins?install=<url>`; installing stays the user's click). The
built-in plugins are not listed. `scripts/plugin-catalog.mjs` writes its data (`portal/public/catalog.json`,
`portal/public/pictures/`, both generated). `npm run portal` serves it on port 5296. `portal/public/sw.js` replaces
the service worker of the app that ran on Pages until 0.2.0 and removes itself.

## Demo

`vite build --mode demo` builds the demo of GitHub Pages (`/<repository>/demo/`): the plugins of
`src/plugins/demo.ts` – the built-in ones without the AI assistant and the remote API, plus the showcase packages
(views, goals, portfolios, reporting, workload, time tracking, forms, pages, tables) built in – no server, no
sign-in, no service worker and no plugin installation. Its data lives in memory (`memoryBackend`), so changes are
gone after a reload. `src/demo/startDemo.ts` opens the sample workspace and shows the corner badge. A normal build
contains none of it.

## Docker

`Dockerfile` builds one image: the Ovaro server with the built app, on port 8787, as the user `node`. It needs a
PostgreSQL (`DATABASE_URL`). `compose.yaml` runs it with `postgres:17-alpine` (data in the volume `ovaro-db`;
`POSTGRES_PASSWORD` is required) and publishes it only on this computer (`OVARO_HTTP_PORT`, default 8787) – this is
the file Coolify deploys. `compose.dev.yaml` (`npm run db`) is only the database for development and tests. Running
it, every variable and backups: [Server and accounts](docs/wiki/server.md).

## Desktop app

The desktop app (Tauri, `src-tauri/`) is a window onto an Ovaro server: `ui/` is the page that asks for the address,
`src/lib.rs` opens the server's pages in the window – without access to the computer –, everything else in the browser,
and sends the sign-in through the browser (`/auth/desktop/…` in `server/auth.ts`). `npm run desktop` starts it (give it
`http://localhost:5290`), `cargo test` in `src-tauri/` tests it, `npm run desktop:build` makes the
installers in `src-tauri/target/release/bundle/`. It needs Rust (rustup) and, on Windows, WebView2 (part of Windows
11). The app icons come from `public/icons/icon-512.png` (`npx tauri icon public/icons/icon-512.png`).

## Remote control (development)

With `npm run dev` the dev server also takes REST requests under `/api` and MCP requests at `/mcp`, and runs them as
commands in the Ovaro tab used last (plugin `remote-api`, server code in `src/plugins/builtin/remote-api/server/`).
Its paths (`/api/health`, `/api/commands`, `/api/docs` …) are answered by the dev server itself; every other `/api`
path goes on to the Ovaro server. The production build and the Docker image have no remote control.

```bash
curl http://localhost:5290/api/health
curl http://localhost:5290/api/commands
curl -X POST -H "Content-Type: application/json" -d '{"name":"Write the brief"}' http://localhost:5290/api/commands/task.create
claude mcp add --transport http ovaro http://localhost:5290/mcp
```

Every command with `description` and `params` is documented at `/api/docs` (Swagger UI, dev only) and
`/api/openapi.json`, and is one MCP tool (`task_create` for `task.create`). `remote: false` keeps a command out,
`readOnly: true` marks one that only reads. Clients that only speak stdio start
`node src/plugins/builtin/remote-api/server/mcpStdio.mjs` (`OVARO_URL`, `OVARO_REMOTE_TOKEN`). Only this computer may
call it; from elsewhere only with `Authorization: Bearer <token>` where the dev server was started with
`OVARO_REMOTE_TOKEN=<token>`.

## AI assistant (development)

The plugin `ai-assistant` talks to a local OpenAI-compatible server (Ollama, LM Studio, LiteLLM, custom) straight
from the browser; servers without CORS headers are reached in development through the dev server's proxy
`/__ai_proxy` (`src/plugins/builtin/ai-assistant/server/proxy.ts`). The assistant uses the same commands as the remote
API as tools: `readOnly` commands run at once, every other one waits for the user's yes and then runs inside one
undoable command, so one answer is one undo step.

## Releases

The versions are raised in each change, in the working tree, before it is committed – nothing commits for you:

```bash
npm run bump -- view-board=minor inbox=patch   # plugins that changed (the app follows with the highest level)
npm run bump -- app=patch                      # a change outside the plugins
```

- **Levels:** new features `minor`, fixes and translations `patch`, breaking changes `major`.
- **Versions add up until they are released:** the base is the newest tag `v<x.y.z>` – several changes before a
  release make one version.
- **What the script edits:** `package.json` and `package-lock.json`, the plugin's manifest version
  (`src/plugins/builtin/<id>/index.ts`), the newest section of its `CHANGELOG.md` and of the root
  [CHANGELOG.md](CHANGELOG.md) – with a row in the version table and a column in the plugin table. Write the entries
  (what changed, for users) yourself, with the plugin's new version in brackets at the root entry, e.g. _(Board view
  1.1.0)_.
- **After a release** the next `npm run bump` writes the release date into the released headings
  (`– <date> · Ovaro <version>`) and opens the next version.
- `test/unit/versions.test.ts` checks that package.json, the manifests and the changelogs agree, and that every plugin
  folder has its row in the root changelog.

**GitHub Actions** (`.github/workflows/`, actions pinned to commit SHAs):

- **CI** – on every push and pull request: lint, format, types, unit tests, wiki, the app's and the portal's build,
  and the browser tests (their report is kept a week when they fail), with PostgreSQL as a service.
- **Release** – on every push to `main` (like Shap3D.ai's): when `package.json` has a version without a tag
  `v<version>`, it checks (lint, format, build), makes a draft release with the version's `CHANGELOG.md` section and
  the web build as a zip (the app for the server's `OVARO_STATIC`), pushes the Docker image to GHCR
  (`ghcr.io/<owner>/ovaro` – the Ovaro server with the app; tags `<version>`, `<major>.<minor>`, `latest`) and then
  publishes the release, which creates the tag. The desktop installers are paused since 0.4.0. Nothing in it commits
  to the repository.
- **Plugin release** – on every push to `main` that touches `plugins/`: every package whose version has a dated
  `CHANGELOG.md` section and no tag `<id>-v<version>` yet is checked, built and released on its own as a zip.
- **Pages** – on every push to `main`: the plugin portal at `/<repository>/`, every plugin package under
  `/<repository>/plugins/<id>/` and the demo under `/<repository>/demo/`, built from `main` (only with the repository
  variable `DEPLOY_PAGES` = `true`, Settings › Pages › Source: GitHub Actions). The app itself is not on Pages.
