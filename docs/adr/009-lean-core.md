# ADR-009: A lean core, installable plugins, a portal and a demo on the web

- **Status:** accepted (builds on [ADR-001](001-core-vs-plugin.md))
- **Date:** 2026-12-06

## Context

Up to 0.1.0 every plugin shipped with Ovaro, and GitHub Pages ran the whole app. Most teams need a few of the
features from the first day and the rest later or never; a hosted app on a shared site also mixes the data of
everyone who opens it with what we publish. Shap3D.ai solved the same with a small core, plugin packages and a portal
that lists only those packages.

## Decision

1. **Built in is what every team needs from the first day, or what the app needs to work:** Home, Inbox, Ovi, FAQ,
   languages, the List, Board, Calendar, Overview, Files and Note views, messages, status updates, rules, templates,
   team sync, the AI assistant, the remote API and import and export (backup, JSON, CSV). They stay in
   `src/plugins/builtin/<id>/`.
2. **Everything else is an installable package** in `plugins/<id>/` (Timeline, Gantt, Workflow, forms, pages, tables,
   goals, portfolios, reporting, workload, time tracking, AI helpers, Asana sync, repositories and tickets, webhooks,
   calendar export, Trello import), built by `scripts/build-plugins.mjs`, released on its own (`<id>-v<version>`).
   The app hands packages its own Vue, vue-i18n, vue-router, UI library and plugin API (`globalThis.Ovaro`), so a
   package is written like a built-in plugin. Its data stays in the workspace document, so removing a plugin loses
   nothing.
3. **Every plugin names an icon** of the app's icon set (manifest `icon`, package `ovaro.icon`); without one it gets
   the general plugin icon.
4. **GitHub Pages is the plugin portal, not the app** (`pages.yml`, built from `main`): the portal at the root lists
   only the packages, each with its address under `plugins/<id>/` to copy and paste into Ovaro. Ovaro runs on the
   user's computer (desktop app, web build, Docker). A replacement service worker removes the one of the app that ran
   there before.
5. **A demo under `demo/`** (`vite build --mode demo`) shows Ovaro with a made-up team: the built-in plugins without
   the AI assistant, team sync and the remote API, plus the showcase packages built in; no plugin installation, no
   service worker, its own database. Left out is what needs a server, a model, a key or trust in foreign code.
6. **What belongs together is one plugin** (Ovaro 0.3.0): two features are one plugin when they share data or code or
   a team nearly always wants both – Timeline and Gantt, time tracking with the Pomodoro timer, goals and portfolios,
   forms and the Workflow tab, the calendar export and the Trello import (More formats); built in, CSV, JSON and backup
   (Import and export) and the FAQ with Ovi (Help and Ovi). They stay apart when they ask for different rights (each
   connector) or serve different people (pages and tables). `src/plugin-host/mergedPlugins.ts` maps an old id to the
   plugin that holds it now: an old package keeps working until its holder is installed, then it goes and its stored
   values move.

## Consequences

- A team that used a moved feature installs its plugin once after the update; the data shows again.
- Browser tests and the screenshot run install the packages they use, the way a user does.
- Core code that links to a moved feature's page (command bar results, inbox targets) leads to "Page not found"
  while the plugin is not installed.
- The demo and the plugins on Pages show `main`; a plugin's release zip is its archived version.
