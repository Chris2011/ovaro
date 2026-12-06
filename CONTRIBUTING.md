# Contributing to Ovaro

Thanks for helping! This page is for developers. What Ovaro is and how to use it is in the [README](README.md); the
plan and the progress are in [MASTERPLAN.md](MASTERPLAN.md).

## Setup

Requirements: Node.js 20.19+ or 22.12+, Git, a current Chrome (for the browser tests).

```bash
npm install
npm run dev
```

Then open <http://localhost:5173>. `npm install` also activates the git hooks (see below).

| Command                                         | Purpose                                                                                                          |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                   | Development server (with the remote API and the AI proxy)                                                        |
| `npm run build`                                 | Type check + production build in `dist/`                                                                         |
| `npm run preview`                               | Serves the production build                                                                                      |
| `npm run typecheck`                             | Type check only (`vue-tsc`)                                                                                      |
| `npm run test` / `npm run test:watch`           | Unit tests (Vitest, happy-dom, fake-indexeddb)                                                                   |
| `npm run test:e2e`                              | Browser tests (Playwright, uses the installed Google Chrome; `PW_CHANNEL=chromium` for Playwright's own browser) |
| `npm run lint` / `npm run lint:fix`             | oxlint on `src`, `test`, `scripts`, `portal/src`, `plugins`                                                      |
| `npm run format` / `npm run format:check`       | oxfmt on the same folders                                                                                        |
| `npm run wiki:lint`                             | Checks the LLM wiki (links, named files, page headers, index)                                                    |
| `npm run bump -- <name>=<level>`                | Raises the versions of the app and of the plugins a change touches, with their changelogs (see Releases)         |
| `npm run storybook` / `npm run build-storybook` | Storybook of the `Ov*` UI library on port 6026 / static build                                                    |
| `npm run screenshots`                           | The pictures of the README, the wiki and the plugins in `docs/screenshots/` (see Screenshots)                    |
| `npm run plugins:build`                         | Builds the installable plugin packages of `plugins/` into `public/plugins/` (see plugins/README.md)              |
| `npm run portal` / `npm run portal:build`       | The plugin portal on port 5296 / its build in `dist-portal/` (see Plugin portal)                                 |
| `npx vite build --mode demo`                    | The demo of GitHub Pages (see Demo); `BASE_PATH=/ovaro/demo/` for its address there                              |
| `npm run sync-server`                           | The team's sync server on port 8787 (see Sync server)                                                            |
| `npm run desktop` / `npm run desktop:build`     | The desktop app (Tauri) / its installers (see Desktop app)                                                       |

## Structure: package by feature

Code is grouped by **feature**, not by layer ([ADR-002](docs/adr/002-package-by-feature.md)). Everything a feature
needs – view, components, composables, store, commands, repository – lives in one folder.

```
src/
├─ app/            bootstrap: startApp.ts (only wires the features), services.ts, App.vue, styles.css
├─ shell/          rail, hub sidebars, top bar, Create menu, profile menu, corner items, logo; slots for plugins
├─ workspace/      document model, schema + migrations, store (patch undo), repository, commands, queries,
│                  domain events, the `workspace` service, demo seed
├─ task/           task pane, quick add, pickers (assignee, due, tags), field editor, activity feed, formulas
├─ projects/       project page and header, view host, view toolbar, useViewConfig, My tasks, project browser
├─ people/         people and team pages
├─ commands/       command registry, undo history, keybindings with Tab chords, UI command runner
├─ palette/        command bar (prefixes > @ # /, fuzzy search, quick create)
├─ plugin-host/    plugin manager, host, context, plugin storage, service registry, packages, plugins page
├─ formats/        file format registry, data.import / data.export, fragment merge (service `formats`)
├─ settings/       settings store, repository, commands, page, sections from plugins
├─ tours/ help/ glossary/ toast/ pwa/
├─ shared/         generic code only: errors, events, contributions, persisted, dates, i18n/, storage/db.ts,
│                  ui/ (the Ov* library)
├─ plugin-api.ts   the public plugin API – the only app module plugins import
├─ plugins/index.ts         the list of built-in plugins, in activation order
├─ plugins/demo.ts          the plugins of the demo (built-in ones and showcase packages)
├─ plugins/builtin/<id>/    one folder per plugin: index.ts (manifest with version), i18n/, CHANGELOG.md,
│                           README.md where the plugin shows something
├─ demo/           the demo on the web: its sample workspace, its corner badge
└─ main.ts         core routes and start
test/unit/         Vitest (setup in test/setup.ts)
test/e2e/          Playwright
test/screenshots/  the screenshot run (with the demo's sample workspace, src/demo/sampleWorkspace.ts)
server/            the sync server (rooms, relay, webhooks)
portal/            the plugin portal (a page of its own, built with the app's tools)
plugins/           installable plugin packages (guide: plugins/README.md), built into public/plugins/ – the
                   features outside the core (ADR-009)
src-tauri/         the desktop app
.github/workflows/ CI (checks, browser tests), Release (web zip, desktop installers, Docker images), Plugin release,
                   Pages (plugin portal, plugins, demo)
.storybook/        Storybook config; stories live next to their component (src/shared/ui/*.stories.ts)
docs/adr/          architecture decisions
docs/llm-wiki/     code rules (for people and AI agents)
docs/research/     feature research (names the reference product, like the README's notice and the legal notice)
docs/wiki/         user documentation (the README links its pages), credits-and-legal.md
docs/screenshots/  pictures of the README, the wiki, the plugins' READMEs and the portal (npm run screenshots)
scripts/           bump.mjs, build-plugins.mjs (the packages), plugin-catalog.mjs (the portal's data)
```

Core and plugins: the core provides the workspace, commands, shell slots and services; every feature a user sees
and could do without is a plugin ([ADR-001](docs/adr/001-core-vs-plugin.md)). The data model is one JSON document per
workspace with patch undo ([ADR-004](docs/adr/004-workspace-document.md), [ADR-006](docs/adr/006-patch-undo.md)); everything is local for now
([ADR-005](docs/adr/005-local-first-and-sync.md)).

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
to work (Home, Inbox, the basic views, rules, templates, sync, import and export – [ADR-009](docs/adr/009-lean-core.md)).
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

## Sync server

`npm run sync-server` starts the team's sync server (`server/`, plain Node 22, no dependencies; ADR-007) on port 8787
with its data in `server-data/` (`OVARO_PORT`, `OVARO_DATA`). The first start prints the admin token once – Team sync
uploads a workspace with it. Run it behind HTTPS (a reverse proxy) when other machines reach it. Its logic is in
`server/rooms.ts` (tested in `test/unit/syncServer.test.ts`, which also starts the real server). `POST /relay` calls
ticket services that refuse browsers (Jira Cloud) for members: only https `*.atlassian.net` and the hosts in
`OVARO_RELAY_HOSTS` (comma-separated, e.g. a self-hosted Jira) – see `server/relay.ts` and ADR-008. `POST /hooks/<key>`
takes webhooks (no token, the key is the secret) and signals the browsers listening at `/hooks/<key>/events`; it
stores nothing and passes on no content. The service must reach the server, so webhooks need a public address.

## Screenshots

`npm run screenshots` builds the app, installs the plugin packages it shows, opens the sample workspace of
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
`src/plugins/demo.ts` – the built-in ones without the AI assistant, team sync and the remote API, plus the showcase
packages (views, goals, portfolios, reporting, workload, time tracking, forms, pages, tables) built in – its own
database (`ovaro-demo`), no service worker and no plugin installation. `src/demo/startDemo.ts` opens the sample
workspace on the first visit and shows the corner badge. A normal build contains none of it.

## Docker

`Dockerfile` has two targets: `dev` (default – the dev server with the remote API) and `static` (the production build
behind nginx, `docker/nginx.conf` with its security headers). `docker compose up` starts the first on
<http://localhost:5173>, published only on this computer: inside the container connections come from the container
network, so `OVARO_REMOTE_TRUST_NETWORK=1` lets them use the remote API (`src/shared/requestGuard.ts`) – publish the
port elsewhere only with `OVARO_REMOTE_TOKEN`. `docker compose --profile static up static` serves the build on
<http://localhost:8080>. Releases push both images to GHCR.

## Desktop app

`npm run desktop` opens Ovaro in a Tauri window (dev server inside), `npm run desktop:build` makes the installers in
`src-tauri/target/release/bundle/`. It needs Rust (rustup) and, on Windows, WebView2 (part of Windows 11). The app
icons come from `public/icons/icon-512.png` (`npx tauri icon public/icons/icon-512.png`).

## Remote control (development)

With `npm run dev` the dev server also takes REST requests under `/api` and MCP requests at `/mcp`, and runs them as
commands in the Ovaro tab used last (plugin `remote-api`, server code in `src/plugins/builtin/remote-api/server/`):

```bash
curl http://localhost:5173/api/health
curl http://localhost:5173/api/commands
curl -X POST -H "Content-Type: application/json" -d '{"name":"Write the brief"}' http://localhost:5173/api/commands/task.create
claude mcp add --transport http ovaro http://localhost:5173/mcp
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
  and the browser tests (their report is kept a week when they fail).
- **Release** – on every push to `main` (like Shap3D.ai's): when `package.json` has a version without a tag
  `v<version>`, it checks (lint, format, build), makes a draft release with the version's `CHANGELOG.md` section and
  the web build as a zip, adds the desktop installers (Windows, macOS universal, Linux), pushes the Docker images to
  GHCR (`ghcr.io/<owner>/ovaro` – `dev` with the remote API, `-static` with nginx) and then publishes the release,
  which creates the tag. Nothing in it commits to the repository.
- **Plugin release** – on every push to `main` that touches `plugins/`: every package whose version has a dated
  `CHANGELOG.md` section and no tag `<id>-v<version>` yet is checked, built and released on its own as a zip.
- **Pages** – on every push to `main`: the plugin portal at `/<repository>/`, every plugin package under
  `/<repository>/plugins/<id>/` and the demo under `/<repository>/demo/`, built from `main` (only with the repository
  variable `DEPLOY_PAGES` = `true`, Settings › Pages › Source: GitHub Actions). The app itself is not on Pages.
