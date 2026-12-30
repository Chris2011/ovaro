# Ovaro – Master plan

> **Status:** 2026-12-10 · P0–P17 done; 0.4.0: server first – PostgreSQL, sign-in with Google (OpenID Connect),
> task numbers and `#` links (ADR-010).
> Feature reference: [docs/research/asana-feature-inventory.md](docs/research/asana-feature-inventory.md) (what the market leader offers, verified 2026).

Ovaro is a work-management app in the browser: tasks, projects, goals, portfolios, reporting, automation and knowledge
pages – with feature parity to the leading tool, including its premium tiers and its 2025–2026 additions – plus a plugin
system, a local AI assistant, a guide character ("Ovi") and a command bar. Local-first: everything runs and is stored in
the browser; a sync server comes later (P13).

Architecture, tooling and rules come from Tonwerk (same author): package by feature, everything is a command, plugins
for every visible feature, `Ov*` UI library on daisyUI, vue-i18n, Dexie, an LLM wiki for the coding rules.

---

## 1. Vision in one sentence

Everything a team needs to plan and finish work – from a personal to-do list to company goals – in one fast app that
works offline, explains itself (Ovi), is driven from the keyboard (command bar) and can be extended (plugins) and
operated by an AI that uses the same commands as the user.

## 2. Role models and what we take from them

| Role model          | What we take                                                                                                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Asana (reference)   | Data model, views (List, Board, Timeline, Gantt, Calendar, Workload, Dashboard), My tasks, Inbox, Goals, Portfolios, Rules, Forms, Templates, Pages, AI assists – see the inventory. |
| Linear              | Keyboard-first, fast command bar, instant UI.                                                                                                                                        |
| Notion              | Pages with nesting, slash commands (later).                                                                                                                                          |
| Tonwerk / shap3d.ai | Plugin host, command registry, undo, palette, AI assistant with tool calling, guide, tours, help search, LLM wiki.                                                                   |

### Legal guard rails (binding)

- Own name, logo, colours, icons, texts and illustrations. No logos, screenshots, icons or copy of other products in the
  app or the repository. "Asana" appears only in the research file and in importer names ("Import from Asana CSV").
- Feature parity is allowed; copying trade dress is not: our own layout details, palette and wording.
- No code from GPL/AGPL projects; licences of every bundled library in `NOTICE`.

## 3. Tech stack

| Area      | Choice                                                                                       |
| --------- | -------------------------------------------------------------------------------------------- |
| Framework | Vue 3.5 (`<script setup>`, TS 6), Vite 8                                                     |
| Styling   | Tailwind 4 + daisyUI 5, two own themes (`ovaro-light`, `ovaro-dark`)                         |
| State     | Pinia (UI state), one workspace document per workspace (plain JSON) with patch undo          |
| Storage   | Ovaro server (`server/`, Node 22) with PostgreSQL – records as JSONB rows (ADR-010)          |
| Sign-in   | OpenID Connect (Google first), sessions as HttpOnly cookies                                  |
| i18n      | vue-i18n, English source, German translation; every plugin brings its own                    |
| Utilities | VueUse                                                                                       |
| Tests     | Vitest + happy-dom (unit, memory backend), Playwright (E2E) – both against PostgreSQL        |
| Quality   | oxlint, oxfmt, husky + lint-staged, Storybook for the UI library                             |
| AI        | Local models over OpenAI-compatible APIs (Ollama, LM Studio, LiteLLM, custom) – from Tonwerk |

## 4. Audience and UX principles

- Teams of 1–50 and individuals. German and English.
- **Fast:** every action under 50 ms, optimistic, no spinners for local data.
- **Keyboard-first:** command bar (`Mod+K`), Tab-chords like the reference (`Tab+Q` quick add, `Tab+M` assign to me …),
  `?` shows all shortcuts.
- **Self-explaining:** Ovi offers help for the open page, tours for first visits, a searchable help.
- **Everything undoable:** `Mod+Z` / `Mod+Shift+Z` for every change, the AI's changes too (one step per answer).
- **Accessible:** WCAG 2.2 AA, full keyboard use, screen reader labels, reduced motion.
- **Simple mode by default**, pro mode shows advanced fields and options.

## 5. Architecture: core vs. plugins

### 5.1 Core (small)

`app` (wiring), `shell` (rail, sidebar, top bar, task pane host), `workspace` (model, store, repository, commands,
queries), `commands` (registry, history, keybindings), `palette` (command bar), `plugin-host`, `settings`, `toast`,
`tours`, `help`, `shared` (errors, events, i18n, storage, `ui/` library).

### 5.2 Plugins (builtin, `src/plugins/builtin/<id>/`)

Since 0.2.0 (ADR-009) only what every team needs from the first day is built in; the rest are installable packages in
`plugins/<id>/` (views Timeline, Gantt, Workflow; forms, pages, tables; goals, portfolios, reporting, workload, time
tracking; AI helpers; Asana sync, issue sync, webhooks; calendar export, Trello import). Since 0.3.0 what belongs
together is one plugin (P16): Timeline and Gantt (`view-timeline`), Forms and workflow (`forms`), Goals and portfolios
(`goals`), Time tracking with Pomodoro (`time-tracking`), More formats (`more-formats`); built in Import and export
(`import-export`) and Help and Ovi (`guide`). The table keeps the phase where each was built.

| Plugin                                                               | Phase   | What                                                                        |
| -------------------------------------------------------------------- | ------- | --------------------------------------------------------------------------- |
| `languages`                                                          | P0      | UI language                                                                 |
| `home`                                                               | P1      | Home page with widgets                                                      |
| `my-tasks`                                                           | P1      | My tasks with auto sections                                                 |
| `view-list`                                                          | P1      | List view (grouping, sorting, filters, inline edit, bulk edit)              |
| `task-pane`                                                          | P1      | Task details pane                                                           |
| `search`                                                             | P1      | Search + advanced search, saved searches                                    |
| `view-board`                                                         | P2      | Board view                                                                  |
| `view-calendar`                                                      | P2      | Calendar view                                                               |
| `view-overview`                                                      | P2      | Project overview (brief, members, resources, milestones, status)            |
| `view-files`, `view-note`, `messages`                                | P2      | Files tab, note tab, messages                                               |
| `custom-fields`                                                      | P3      | Field library, field editor, formulas                                       |
| `view-timeline`, `view-gantt`                                        | P4      | Timeline and Gantt with dependencies, critical path, baselines              |
| `approvals`, `proofing`                                              | P4      | Approval tasks, image annotations                                           |
| `inbox`, `status-updates`                                            | P5      | Notifications, status updates                                               |
| `rules`, `forms`, `templates`, `bundles`, `view-workflow`            | P6      | Automation                                                                  |
| `goals`, `portfolios`, `reporting`, `workload`, `time-tracking`      | P7      | Strategy                                                                    |
| `pages`, `tables`                                                    | P8      | Knowledge                                                                   |
| `format-csv`, `format-json`, `format-ical`, `format-trello`, `print` | P9      | Import / export                                                             |
| `ai-assistant`, `ai-assists`, `ai-teammates`, `dash`                 | P10     | AI                                                                          |
| `guide` (Ovi), `onboarding`, `faq`                                   | P11     | Help                                                                        |
| `remote-api`, `marketplace`, `webhooks`                              | P12     | Extensibility                                                               |
| `asana-sync`, `team-sync`                                            | P12/P13 | Asana mirror, team sync through the own server                              |
| `issue-sync`                                                         | P14     | GitHub, GitLab, Bitbucket, Jira, Redmine, Trello: issues as tasks (ADR-008) |
| `example`                                                            | P0      | Template for plugin authors (dev only)                                      |

### 5.3 Plugin API

Tonwerk's `PluginContext` (commands, ui, help, i18n, services, storage, log) plus:

- `ctx.workspace.get()` – read-only workspace; `ctx.workspace.on(event, fn)` – domain events (`task.created`,
  `task.completed`, `task.moved`, `task.updated`, `comment.added` …) for rules, inbox and plugins.
- `ctx.ui.registerNavItem` – sidebar entries per hub; `ctx.ui.registerProjectView` – a tab in the project header;
  `ctx.ui.registerTaskSection` – a block in the task pane; `ctx.ui.registerHomeWidget`; `ctx.ui.registerCreateItem` –
  entries of the "Create" menu.
- `ctx.services.get('formats')` – import/export formats; `ctx.services.get('queries')` – shared task queries.
- Every change to the workspace goes through commands (`ctx.commands.execute('task.update', …)`), never directly.

### 5.4 Data model

See `src/workspace/types.ts` (schema 1). One `Workspace` document holds records of users, teams, projects, sections,
tasks, custom fields, tags, stories (comments + activity), status updates, goals, portfolios, messages, rules, forms,
templates, pages, notifications, attachments (metadata; bytes in the `files` table) and time entries. Order lives in id
arrays on the parent. My tasks is a project of kind `my-tasks` per user. Multi-homing through `Task.memberships`.

Undo keeps patches (ADR-006); the clone before each command remains. **Shortcut:** fine up to ~50 000 tasks; above that track writes
with a copy-on-write proxy instead of cloning.

### 5.5 Folder structure

```
src/
├─ app/            bootstrap only (startApp, services, App.vue, styles.css)
├─ commands/       registry, history (undo), keybindings, Tab chords
├─ palette/        command bar (commands + search + navigation, prefixes > @ #)
├─ plugin-host/    host, context, manager, storage, services, plugins page
├─ workspace/      types, schema + migrations, store, repo, commands, queries, events, seed data
├─ shell/          rail, sidebar, top bar, create menu, task pane host, not found
├─ settings/ toast/ tours/ help/ pwa/
├─ shared/         errors, events, contributions, persisted, i18n/, storage/db.ts, ui/ (Ov* components), dates
├─ plugins/        index.ts + builtin/<id>/ (one folder per plugin)
└─ main.ts, plugin-api.ts
```

## 6. Formats (P9)

| Format                                                                                                               | Import    | Export |
| -------------------------------------------------------------------------------------------------------------------- | --------- | ------ |
| Ovaro backup (`.ovaro.json`, whole workspace)                                                                        | ✔         | ✔      |
| Project JSON (Asana-compatible shape: `data[]` of tasks with `name`, `notes`, `assignee`, `due_on`, `memberships` …) | ✔         | ✔      |
| CSV (column mapping dialog, preview, US and ISO dates, parent task, dependencies, custom fields)                     | ✔         | ✔      |
| Trello JSON (boards → projects, lists → sections, cards → tasks, checklists → subtasks)                              | ✔         | –      |
| iCalendar (`.ics` of My tasks / a project)                                                                           | –         | ✔      |
| Markdown (task list, page)                                                                                           | ✔ (paste) | ✔      |
| Print / PDF (List, Board, Timeline, Dashboard via print styles)                                                      | –         | ✔      |

## 7. Feature specifications

Each section names the plugin and the phase. Details of the reference behaviour: inventory § in brackets.

### 7.1 Shell (core, P0) [inv 2.1, 2.2]

Left rail with hubs **Work** (Home, Inbox, My tasks, Projects, Portfolios + Favourites + team projects), **Workflow**
(Automations, Templates, Forms, Custom fields), **Strategy** (Goals, Reporting, Workload), **Knowledge** (Pages,
Tables), **People** (Teams, Profiles), **More** (Plugins, Settings, Help). Second column: the hub's sidebar,
collapsible (`Tab+O`). Top bar: **Create** menu (Task, Project, Page, Message, Portfolio, Goal, Table, Invite),
search field that opens the command bar, AI button, help, profile menu (profile, settings, workspace switcher, new
workspace). Task pane slides in from the right on every page.

### 7.2 Workspace (core, P0)

Several workspaces per account (switcher; "New workspace" creates an empty one). Every change goes to the Ovaro
server as patches; changes of others come in live (ADR-010). Commands for every change, grouped: `workspace.*`, `project.*`, `section.*`,
`task.*`, `field.*`, `tag.*`, `comment.*`, `goal.*`, `portfolio.*` … all undoable, with JSON-schema params and a
description (AI tools and remote API use them).

### 7.3 Tasks and the task pane (`task-pane`, P1) [inv 1.2–1.7, 2.3]

Name, complete toggle, assignee, start + due date (+ time, recurrence), projects with section (multi-homing),
dependencies (blocked by / blocking), custom fields, tags, description (Markdown with @mentions), subtasks (nested,
reorder, inline add), attachments (drop files, stored in `files`), activity feed (comments + history, "comments
only" toggle), comment composer with @mentions and likes, collaborators (follow/leave), toolbar (like, attach, add
subtask, copy link, full screen, "…": duplicate, convert to milestone/approval, make recurring, print, delete).
Recurring tasks create the next instance on completion.

### 7.4 My tasks (`my-tasks`, P1) [inv 2.5]

Sections Recently assigned, Do today, Do next week, Do later; auto-promote by due date (settings); List, Board,
Calendar views; private tasks without a project.

### 7.5 List view (`view-list`, P1) [inv 3.1]

Columns (name, assignee, due, fields, projects, tags, created/modified/completed, likes, dependencies) – show/hide,
resize, reorder. Group by section/assignee/due/field/none, sort, filters (completion with "since", assignee, due,
tags, fields, text), saved per view. Inline editing, Enter adds a task below, paste lines → tasks, drag rows between
sections, expand subtasks, multi-select (Mod/Shift+click, Shift+↑/↓) and bulk edit bar, collapsible sections, add
section.

### 7.6 Board (`view-board`, P2) [inv 3.2]

Columns = sections (or grouped by a field/assignee), drag cards and columns, card fields, cover image, counts,
collapse column, WIP limit, "Done" column marks complete.

### 7.7 Calendar (`view-calendar`, P2) [inv 3.4]

Month/week, spans start–due, drag to reschedule, unscheduled drawer, colour by field, weekends toggle, click a day to
add.

### 7.8 Overview, Files, Note, Messages (P2) [inv 2.4, 4.3]

Overview: description, project roles (members), key resources, milestones, status history, connected goals/portfolios.
Files: all attachments of the project's tasks. Note: one Markdown document. Messages: threads with recipients,
comments, likes; convert to task.

### 7.9 Custom fields (`custom-fields`, P3) [inv 1.5]

Types text, number, single/multi select, date, people, currency, percent, checkbox, formula, reference; field library
(shared) and local fields; option colours; formulas over fields and subtasks; locking (pro).

### 7.10 Timeline and Gantt (`view-timeline`, `view-gantt`, P4) [inv 3.3]

Bars start–due, drag to move/resize, milestones (diamonds), draw dependencies, zoom days…years, group by, unscheduled
drawer, today line, conflict highlight; Gantt: tree table + bars, auto-shift dependents, critical path, baselines,
export PNG/print.

### 7.11 Approvals and proofing (P4) [inv 4.7, 4.8]

Approval tasks (Approve / Request changes / Reject), proofing pins on images that create subtasks.

### 7.12 Inbox and status updates (`inbox`, `status-updates`, P5) [inv 4.1, 4.2]

Activity / Bookmarks / Archive tabs, filters, J/K, I archive, reply inline; notifications from domain events for the
current user (and simulated teammates). Status updates on projects, portfolios, goals with template sections and
colours; Home widget.

### 7.13 Home (`home`, P1–P5) [inv 2.6]

Greeting, stats, widgets (My tasks tabs, Projects, People, Goals, Portfolios, Status updates, Notepad, Assigned
tasks, Ovi's daily brief), drag to reorder, size, background.

### 7.14 Automation (P6) [inv 5]

Rules engine on domain events: triggers, conditions (with else branch), up to 20 actions incl. round-robin assignee,
AI action; rule gallery; run log. Forms with branching and a public form page (`/forms/<id>`). Project and task
templates (relative dates). Bundles (rules + fields + sections + templates applied to many projects). Workflow tab
showing intake → sections → rules.

### 7.15 Goals, portfolios, reporting, workload, time (P7) [inv 3.5, 3.6, 4.4–4.6]

Goals: company/team/personal, hierarchy, strategy map, weighted rollups, sources (manual, subgoals, projects, tasks),
time periods, status, fields on goals. Portfolios: nested, columns (status, progress, owner, dates, fields), views
(List, Timeline, Workload, Dashboard, Progress). Reporting: dashboards with charts (bar, column, line, burnup,
burndown, donut, number), sources tasks/projects/goals/time, drill-down, chart gallery. Workload: per-person effort vs
capacity (count, points, hours), drag to rebalance, vacations, allocations, placeholders. Time tracking: estimate,
timer, entries; timesheets (weekly, submit/approve), rates and budgets.

### 7.16 Knowledge (`pages`, `tables`, P8)

Pages: nested Markdown docs with mentions of tasks/projects/people, linked to projects, slash menu. Tables: typed
columns, records, views – a light database.

### 7.17 AI (P10) [inv 6]

`ai-assistant` (from Tonwerk): chat with tool calling over every command, confirm changes, one undo step per answer,
help search as sources. `ai-assists`: summarise task/comments, draft status update, suggest subtasks, suggest fields,
improve text, create project from a brief. `ai-teammates`: AI users that can be assigned tasks and work them off
(prompt + allowed commands). `dash`: daily brief (what is due, blocked, overdue) on Home and from Ovi. Remote API +
MCP (dev) lets external assistants operate Ovaro.

### 7.18 Ovi – the guide (`guide`, P11)

Ovaro's own character, drawn in SVG from the logo (a round, friendly check-mark figure with eyes). Sits in the corner,
never in the way: idle animation, reacts to completed tasks (cheers), errors (puzzled), long idle (tip). Click: bubble
with page help ("Show me this page" tour), tips for the open page, "Ask Ovi" (help search, AI when configured),
keyboard tip of the day, FAQ. Off switch, speech (device voice, off by default), reduced motion.

### 7.19 Command bar (`palette`, core, P0–P1)

`Mod+K` / `Mod+Shift+P`. One field for commands, navigation and search: tasks, projects, people, goals, pages.
Prefixes: `>` commands, `@` people, `#` projects, `/` pages; recents; fuzzy match with highlights; Shift+Enter keeps
it open; shows shortcuts; natural "quick add" (`+ Buy milk tomorrow @me #Groceries`).

### 7.20 Plugins (P12)

Plugins page (switch on/off, details, versions). External plugin packages (`plugins/<id>/`, Vite lib build, Vue shim
like shap3d), catalog JSON, install from URL/zip, permissions shown before install. Webhooks plugin (outgoing HTTP on
domain events).

## 8. Phases

| Phase | Content                                                                                                    |
| ----- | ---------------------------------------------------------------------------------------------------------- |
| P0    | Foundation: copy Tonwerk core, rebrand, workspace model/store/repo/commands, shell, seed demo, tests green |
| P1    | Tasks core: task pane, My tasks, List view, Home, search, create menu, quick add, command bar search       |
| P2    | Board, Calendar, Overview, Files, Note, Messages                                                           |
| P3    | Custom fields, field library, formulas, bulk edit, saved view settings                                     |
| P4    | Timeline, Gantt, dependencies, milestones, approvals, proofing                                             |
| P5    | Inbox, status updates, Home widgets                                                                        |
| P6    | Rules, forms, templates, bundles, workflow tab                                                             |
| P7    | Goals, portfolios, reporting, workload, time tracking                                                      |
| P8    | Pages, tables                                                                                              |
| P9    | Import/export formats, print                                                                               |
| P10   | AI assistant, assists, teammates, dash, remote API                                                         |
| P11   | Ovi, tours, onboarding, FAQ                                                                                |
| P12   | Plugin packages, marketplace, webhooks                                                                     |
| P13   | Sync server (multi-user, real time), patch undo, PWA, desktop                                              |
| P14   | Connectors: GitHub, GitLab, Bitbucket, Jira (issues as tasks, two-way sync), relay, comments, webhooks     |
| P15   | Lean core, installable plugins, plugin portal and demo on GitHub Pages (ADR-009)                           |
| P16   | Fewer plugins: what belongs together is one plugin (ADR-009)                                               |
| P17   | Server first: PostgreSQL, sign-in (OpenID Connect), invitations by address, task numbers and # links       |

## 9. Risks

- **Scope:** parity is huge. Mitigation: phases, each phase shippable; plugins keep the core small.
- **Performance** with many tasks: indexes in `queries`, virtual scrolling in List (P3), patch undo (P13).
- **Single user locally:** teammates are local profiles until P13 – say so in the UI ("local workspace").
- **AI quality** with small local models: commands with clear descriptions, confirmation before changes.

## 10. Quality rules

See [CLAUDE.md](CLAUDE.md) and [docs/llm-wiki/](docs/llm-wiki/README.md). Green before every commit: `npm run lint`,
`npm run format:check`, `npm run build`, `npm run test`, `npm run test:e2e`, `npm run wiki:lint`.

## 11. How we continue

1. Read this plan, CLAUDE.md and the wiki pages the task touches.
2. Take the first open item of the current phase; say goal, options, decision, why.
3. Small steps; propose a commit per step (the maintainer commits).
4. Tick the status, add a log line; new decision → ADR.

---

## Status

Legend: `[ ] open · [~] in progress · [x] done`

### P0 Foundation ✅ (2026-12-01)

- [x] Feature research (inventory) and this plan
- [x] Tonwerk core taken over and rebranded (commands, plugin host, palette, help, tours, toast, settings, shared, AI assistant, remote API, example)
- [x] Workspace model, schema, store (snapshot undo), repository (Dexie), autosave, several workspaces (switcher, empty or demo)
- [x] Workspace commands (task, project, section, field, tag, comment, favourite, user, team) with JSON-schema params + domain events
- [x] Shell: rail with six hubs, hub sidebars, top bar, Create menu, profile/workspace menu, task pane host, phone layout
- [x] Demo workspace (seed)

### P1 Tasks core ✅

- [x] Task pane (fields, multi-homing, dependencies, custom fields, tags, Markdown description with mentions, subtasks, activity, comments, likes, followers, approvals, milestones, recurrence)
- [x] My tasks, List view (group/sort/filter/columns/inline edit/drag/bulk), Home with widgets, quick add (natural language), people and teams pages
- [x] Command bar (search + commands + prefixes + create), Tab chords

### P2 ✅ Board, Calendar, Overview, Files, Note, Messages · P4 ✅ Timeline, Gantt (critical path, baselines, auto-shift) · P5 ✅ Inbox, status updates

### P10 ✅ AI assistant (local models, tool calling), AI helpers, AI teammates · P11 ✅ Ovi guide, FAQ · P12 ✅ external plugins (consent before install, packages, portal, webhooks)

### P3 ✅ field library, formulas · P6 ✅ rules (round robin, AI action), forms (branching, public page), templates, workflow tab

### P7 ✅ goals (strategy map, weighted rollups), portfolios, reporting dashboards (SVG charts), workload, time tracking + timesheets/budgets

### P8 ✅ pages (wiki), tables · P9 ✅ backup, CSV (mapping), JSON, iCal, Trello · Docs ✅ wiki, ADRs, README, CONTRIBUTING, NOTICE, CHANGELOG

### Known gaps (next)

- [x] Portfolio field values in the workspace model (now plugin storage), rule else-branches and bundles, proofing
- [x] Project "Customize" panel and "Share" dialog, row numbers and "+ field" column in List, add-task dropdown (section/milestone)
- [x] System changes without undo steps (due-soon checks, first dashboard), plugin domain events for forms
- [x] E2E specs per plugin (smoke test of every page, project setup, proofing, rules, board rows), Storybook stories for new task widgets

### P17 ✅ Server first (ADR-010)

- [x] Ovaro server in the core (`server/`): PostgreSQL schema with migrations, records as JSONB rows, change log,
      live changes (Server-Sent Events), serves the app with security headers
- [x] Sign-in with OpenID Connect (Google; any provider through `OVARO_OIDC_*`), sessions, `OVARO_ALLOWED_EMAILS`,
      dev sign-in for tests; sign-in page in front of the app, sign out in the profile menu
- [x] Access by address: a person of a workspace may open it; roles decide what changes (only admins change roles
      and addresses, guests read)
- [x] App on `src/backend/` (server and memory backend); Dexie only for the one-time upload of old browser data
- [x] Team sync folded into the core; issue-sync relay and webhooks on the Ovaro server
- [x] Task numbers (`#123`) from the server, `#` picker in descriptions and comments, "Mentioned in", search by number
- [x] Docker image (server + app), `compose.yaml` for Coolify, `compose.dev.yaml` for development, CI with PostgreSQL
- [x] Desktop app as a window onto an Ovaro server
- [x] Attachments in a file storage (S3 or a folder) instead of inside the workspace document (ADR-011)

### P16 ✅ Fewer plugins (ADR-009)

- [x] Packages 19 → 14: Timeline + Gantt (one time axis), Time tracking + Pomodoro, Goals + Portfolios, Forms +
      Workflow tab, calendar export + Trello import = More formats
- [x] Built in 22 → 19: CSV + JSON + backup = Import and export, FAQ + Ovi = Help and Ovi
- [x] Old ids map to their holder (`mergedPlugins.ts`): an installed old package goes when its holder is installed,
      stored values move

### P15 ✅ Lean core, plugin portal, demo (ADR-009)

- [x] Built in only what every team needs from the first day; 17 plugins become installable packages in `plugins/`
- [x] Installed plugins get the app's vue-i18n and vue-router; every plugin has an icon
- [x] GitHub Pages = plugin portal (only the packages, address to copy) + plugin folders; old app service worker removed
- [x] Demo under `/ovaro/demo/` with the sample workspace, without AI, sync, remote API, connectors and installing

### P14 ✅ Connectors (ADR-008)

- [x] Sidebar: projects another app keeps in sync get a group per app ("Synced with Asana", "Synced with GitHub")
- [x] `issue-sync`: GitHub (also Enterprise), GitLab (also self-hosted), Bitbucket, Jira – connect, import a repository
      as a project (issues → tasks: name, description, done, labels), "keep syncing after the import" or not, switch any
      time; two-way three-way merge with conflicts; new tasks become issues; Repository tab with open PRs/MRs and discussions
- [x] Jira Cloud through a relay on the sync server (browsers may not call it directly)
- [x] Comments both ways, assignees as people, milestones as sections or milestones
- [x] Webhooks through the sync server for instant updates
- [x] Asana: the same "keep syncing after the import" choice at its import
- [x] "Sync all" for Asana (linked sync, the rest is mirrored) and for repositories and tickets (linked, sync on)

### P12 ✅ External plugins (rest)

- [x] Install only after the user saw what a plugin is and asks for: a plugin folder with `manifest.json` (read
      without running code), a dialog with name, version, author, source and permissions, a code manifest that must match
- [x] Plugin packages in `plugins/<id>/` (Vite library build, Vue from the app), released on their own, in the portal
- [x] Webhooks plugin: outgoing HTTP calls on workspace events

### Docs and delivery

- [x] README in short with pictures; the details in the user wiki `docs/wiki/` (getting started, features, keyboard,
      AI, import/export, team sync, connectors, remote control, plugins); every plugin's README starts with its picture
- [x] Screenshots from a sample workspace (`npm run screenshots`, `test/screenshots/`)
- [x] Plugin portal (`portal/`, `scripts/plugin-catalog.mjs`): every plugin with picture and README, install links
      into the app (`/plugins?install=<url>`)
- [x] GitHub Actions: CI (checks, browser tests), Release (web zip, desktop installers, GitHub Pages with app and
      portal); the app works under a sub path (service worker, manifest, catalog urls)

### Later

- P13 ✅ sync server (ADR-007), desktop app (Tauri), patch undo (PWA ✅, proofing ✅, bundles ✅, timesheet approvals ✅, E2E per plugin ✅)

## Log

- 2026-12-30 – **Conflicts: ignore:** `asana-sync.resolve` takes `keep: 'ignore'`: a kept conflict with `ignored`, which
  stays kept whatever Asana changes. Listed closed at the end of the conflicts (`SyncKept` with `ignored`).
- 2026-12-26 – **Conflicts: keep in Ovaro only:** `asana-sync.resolve` takes `keep: 'here'`, which marks the conflict
  `kept` instead of settling it. An open conflict already holds a value back on both ways, so a kept one is simply not
  asked again until Asana's side changes (`stillKept` in `merge.ts`). Fixed on the way: subtasks of a deletion that
  waits for the user were deleted in Asana by the next sync.
- 2026-12-25 – **"Connected" means connected:** `projectSync` / `isSynced` (`projectSource.ts`) are the one answer for
  header, sidebar group and badge; a plugin gives it with `ProjectSource.sync` (on, off, failed, disconnected, unknown)
  and `turnOn`. Asana sync: `syncIsOn` (links.auto and not paused) also decides what `pushLive` and the deletions send –
  linked projects that were never switched on (restored backup) sent but never received. Syncs when the workspace opens.
- 2026-12-18 – **Trello, Redmine, Miro** (P14, ADR-008): issue-sync 1.5.0 with two more providers (`trello.ts`,
  `redmine.ts`, shared calls in `http.ts`); start and due are merged fields, a service leaves out what it lacks
  (`undefined`), a list can be the first section (`Provider.sections`). Fixed on the way: a failed push moved the base
  (the next pull took the change back), a push settled an open conflict of the same task, an issue deleted there was
  made again. New package `miro` 1.0.0: a board in a project tab, CSP `frame-src https://miro.com`. Checked against public
  boards and tickets and against fakes; not tried with real accounts.
- 2026-12-17 – **Deleting a synced project asks about the original:** `DeleteProjectDialog` (question in
  `projectDeleteQuestion`, `project.remove`) offers "Also delete it in …" when a project source registers
  `deletesOriginal`. `project.delete` takes `original` and emits `project.deleted` with the removed task and section
  ids. Asana sync keeps them in `links.removed`; `pushProjectDeletions` deletes the Asana project 30 s on (`original`)
  or only drops the links (`forgetProject`); `pushDeletions` and `pushSectionDeletions` skip them. Fixes deleting a
  linked project deleting its tasks in Asana.
- 2026-12-17 – **Project restore, project search, favourites:** `removeRestorable` in `deleteTasks.ts` keeps tasks
  and projects a delete command removed for 30 s (`project.remove` / `project.restore`; the Asana sync waits through
  `isRestorable`); archiving shows a message with "Restore". `searchWorkspace`'s limit counts per kind and the command
  bar sorts its rows into one section per kind, so thousands of tasks no longer hide the projects. `app.searchProjects`
  (`Mod+Shift+O`, `Tab+G`) opens it with `#`. Asana sync: a restored backup imports Asana's favourites; `addInOrder`
  keeps their order.
- 2026-12-17 – **Conflicts, plainer:** single values merge too (`CHOOSABLE`: an empty side takes the other, two values
  → the user picks from the project's sections / linked people or a date; `setLocal` moves a task between sections and
  refuses unknown values). `diffValue` lists each side against the base – for orders the base is `links.order`, entries
  named via their gid, moves found by the longest common run; `SyncDiff` shows only new / removed / moved and the count.
- 2026-12-17 – **Merging sync conflicts (Asana sync 1.4.0):** `merge.ts` `mergeText` (line-based three-way merge
  on a longest common subsequence; overlapping hunks keep both versions, Ovaro's first, and are not `clean`), `mergeLists`
  and `setLocal`; `asana-sync.resolve` takes `keep: 'merge'` with `value` – the value is written here (`asana-sync.setLocal`)
  and the base moved to Asana's, so the push sends it. `asana-sync.conflicts` adds the project and the merge proposal
  (base from the snapshot). `SyncKind` marks + added, − deleted, ~ changed; changes carry their project.
- 2026-12-17 – **Restored backups stay connected (Asana sync 1.4.0):** `readBackup` keeps the links it builds
  (`syncedAt` = `exportedAt`), the format hands them over through the new `ImportResult.imported` hook, which `data.import`
  calls after the fragment is in; `sync.mergeLinks` adds them, links already there win. Gids linked here already come in
  as paused copies. The Asana page counts projects and reloads on a workspace switch.
- 2026-12-17 – **Sidebar width and project context menu:** `OvResizeHandle` (separator with arrow keys, double click
  resets; the model lags one tick behind, so the handle commits its own value) and setting `sidebarWidth` through
  `app.setSidebarWidth`; `OvContextMenu` at the pointer (or under the element from the keyboard). The project menu is
  `ProjectMenuItems`, shared by the header and the right click in the sidebar. App 0.9.1.
- 2026-12-16 – **`npm run dev:mine`:** `scripts/dev-mine.mjs` starts a database of its own (compose project `ovaro-mine`,
  port 54329), the server on 127.0.0.1:8788 (`OVARO_HOST`) and Vite in the mode `mine` on 5291; `OVARO_DEV_USER` signs in
  by itself, `src/plugins/mine.ts` has every plugin from the source. The demo no longer reads the pre-server database. App 0.9.1.
- 2026-12-10 – **Files and desktop app** (ADR-011): `server/storage.ts` (S3 with its own Signature V4, or a folder),
  `server/files.ts` (upload, ranges, `adoptFiles`/`adoptPatches` keep every `data:` address out of the database,
  `moveFilesOut` at the start, `deleteUnusedFiles` daily), table `files`; service `files` in the app, backups embed and
  take out files (`src/files/embeddedFiles.ts`). Run against MinIO and a folder. Desktop app: `src-tauri/src/lib.rs`, the
  sign-in through the browser (`/auth/desktop`), release job on again. Not yet run: Google sign-in in the desktop app,
  its macOS and Linux builds. App 0.9.0, view-files 1.1.0, import-export 1.0.2, forms 1.3.0, asana-sync 1.3.2.
- 2026-12-10 – **Deleting tasks:** `task.askDelete` (UI: pane, Tab+Delete, bulk) asks (`DeleteTaskDialog`, setting
  `confirmDelete`), deletes with `task.bulkDelete` and offers `task.restore` for 30 s – `restoreRemoved` puts back what
  the patches removed on top of later changes; then `history.forget`. `isRestorable` makes asana-sync wait. New
  `OvCheckbox`. **GitHub page** rebuilt like the Asana page (`RepoRow`), reconnecting adopts links. **Sidebar:** groups
  fold (`collapsedGroups`), `ProjectDot` shows the app's initials (no logos: own brand only).
- 2026-12-09 – **Issue links:** `ctx.ui.registerLinkSource({ prefix, find, empty })` (`linkSources.ts`): `#<prefix>` in
  `MentionTextarea` lists a plugin's links in groups; issue-sync offers `#gh`, `#gl`, `#bb`, `#jira` (`linkIssues.ts`,
  imported issues; a plain link to the issue, so it survives the sync). Its page moved to the More hub. `task.close`
  no longer needs the task to exist (Escape is `task.escape`). App 0.8.0, issue-sync 1.4.0.
- 2026-12-09 – **Search:** `PluginsView` filters both tabs (`matchesSearch`); `searchWorkspace(…, projectId)` puts the
  open project's tasks (with subtasks) first, the command bar shows them as group `here`. Asana page: messages float
  (a sticky box without height), so no button moves. App 0.8.0, asana-sync 1.3.1.
- 2026-12-09 – **Asana page:** `OvButton` has `loading` (spinner, blocked); the page keeps its own running jobs instead
  of blocking every button on `status.busy` (syncs queue in `exclusive`, `setAuto` too now). Connection as a card.
- 2026-12-09 – **Connected or not:** `ctx.ui.registerProjectSource({ apps, to, connected })` (`projectSource.ts`); asana-sync
  and issue-sync use it, `ProjectHeader` shows connected / not connected / plugin missing. `project.source` alone says
  nothing about the connection. `keptLinks()`: the `links:<workspace>` rows of the pre-server database come along (local
  demo, `data.uploadLocal`), tokens do not. Sidebar filter no longer shrinks. App 0.7.0, both plugins 1.3.0.
- 2026-12-09 – **Local demo shows kept workspaces:** `demoBackend` loads `keptWorkspaces()` (the pre-server
  IndexedDB `ovaro`, migrated) instead of `sampleWorkspace()` when `import.meta.env.DEV` – the Asana import of
  2026-12-02 lived there and vanished from `npm run dev` with 0.4.1. Never in the web demo. App 0.6.1.
- 2026-12-09 – **Split view:** `ProjectPage` opens a second project beside it with `?split=<id>&splitView=<view>`
  (`ProjectSplitPane`, the header's "Split view" button; side by side from `lg`, stacked below). The List puts the
  dragged task or section in the drag data (`application/x-ovaro-task` / `-section`), so the other pane's List takes
  it: `task.moveToProject` (new `index`) or the new `section.moveToProject` (with its tasks; the last section stays;
  within one project it reorders). One undo step each. App 0.6.0, List view 1.1.0.
- 2026-12-08 – **Synced projects say so:** `ProjectHeader` shows `project.syncNote` under the name while
  `project.source` is set and not paused (the chip's tooltip alone was easy to miss). App 0.5.1.
- 2026-12-08 – **Asana backups open again:** the file of asana-sync's "Download all projects" (`format:
  ovaro-asana-backup`) was read by the JSON format and called damaged. Formats can now know a file by its content
  (`DataFormat.sniff`, wins over the extension and over the chosen button); asana-sync 1.2.0 registers
  `asana-backup`, which runs each project through `applyPull` on a copy of the workspace and imports what the copy
  gained as a fragment (projects with `source.paused`, so not grouped as synced). Without the plugin the JSON format
  throws `format.needsPlugin`. Checked with a real backup: 41 projects, 3374 tasks, 1212 comments in 1.8 s.
- 2026-12-08 – **Plugins page with tabs:** Installed / Available (`OvTabs`; `?tab=available` or `?install=` opens the
  second). Locally (dev build in demo mode) the catalog installs too. The demo note's Plugins button pointed at the
  app itself locally (portal URL = one folder up from `/`); in dev it now opens Plugins › Available.
- 2026-12-08 – **Local without sign-in:** `npm run dev` is the demo locally (`vite --mode demo`: memory backend, sample
  workspace, all plugins; in dev also the AI assistant and the remote API), `npm run dev:server` the app against the
  Ovaro server with sign-in. Production is unchanged: server and sign-in always.
- 2026-12-07 – **Server first** (P17, ADR-010): the data moved from IndexedDB to the Ovaro server with PostgreSQL
  (`server/db.ts`: users, identities, sessions, workspaces with root JSON, `records` one row per record, `changes`,
  `user_settings`, `plugin_data`). The sync server's patch protocol is the core's: `src/workspace/serverSync.ts` sends
  every step's patches (keepalive, so a reload right after a change keeps it), the server checks before-values,
  numbers new tasks (`amended`) and streams changes to the other windows. Sign-in: OIDC with PKCE (`server/auth.ts`,
  `jose`), cookie sessions, `X-Ovaro: 1` on changing calls. Access: a person with the account's address; members may
  invite (add a person), only admins change roles and addresses. Team sync plugin removed; issue-sync 1.2.0 uses
  `/api/relay` and `/api/hooks`. Routes of the remote-API bridge stay in the dev server; other `/api` paths go to the
  Ovaro server (Vite proxy). Fixed on the way: path parts must be decoded (`external%3Agoals`), an install is stored
  before it says "Installed", the plugins' disabled list is written only when it changes. Desktop release paused.

- 2026-12-07 – **Fewer plugins** (P16, ADR-009 point 6): related plugins merged – `view-gantt` into `view-timeline`
  (Gantt uses the Timeline's axis, `GanttAxis`/`axis.ts` gone), `pomodoro` into `time-tracking`, `portfolios` into
  `goals` (subfolder `portfolios/`), `view-workflow` into `forms`, `format-ical` + `format-trello` → new package
  `more-formats`; built in `format-csv`/`-json`/`-ovaro` → `import-export` (subfolders), `faq` into `guide`. Each part
  keeps its i18n namespace, command ids and routes, so rules, the AI and links still work; slot ids that would clash
  inside one plugin got a prefix (`csv-export`, `json-export`). `MERGED_INTO` maps old ids: at start an old installed
  package whose holder is installed is dropped, installing a holder removes the old ones, plugin storage moves (the
  portfolios' legacy `values`). Packages 1.2.0 (`more-formats` 1.0.0), `guide` 1.1.0, `import-export` 1.0.0, app 0.3.0.
  Pomodoro does not book its rounds as time – the task timer does that already.

- 2026-12-06 – **Lean core, plugin portal, demo** (P15, ADR-009): 17 plugins moved from `src/plugins/builtin/` to
  installable packages in `plugins/<id>/src/` (version 1.1.0 each, `export default`, manifest from `package.json`);
  installed plugins get the app's `vue-i18n` and `vue-router` too (`globalThis.Ovaro.i18n/.router`, shims in
  `build-plugins.mjs`). Every plugin names an icon (`manifest.icon`, `ovaro.icon`; Plugins page, install dialog,
  portal). GitHub Pages (`pages.yml`, every push to main): the portal lists only the packages, with **Copy address**
  (`plugins/<id>/` beside it); `portal/public/sw.js` removes the old app's service worker. Demo `vite build --mode
  demo` under `demo/`: built-in plugins minus AI assistant, team sync, remote API, plus the showcase packages; own
  database `ovaro-demo`, sample workspace on the first visit (`src/demo/`), no plugin installation, no service worker.
  E2E and screenshots install the packages they use (`test/e2e/installPlugins.ts`). Notes: core links to a moved
  feature's page (command bar, inbox) end on "Page not found" while it is not installed; data of the old hosted app
  stays in the browsers' `ovaro` database, unreachable on Pages.
- 2026-12-06 – **Release like Shap3D.ai's**: `release.yml` runs on every push to main (checks itself, decides by the
  tag only), adds Docker images on GHCR (`Dockerfile`: `dev` with the remote API, `static` with nginx,
  `docker/nginx.conf` with CSP; `compose.yaml`), Pages (app + portal) and the desktop installers, then publishes;
  `plugin-release.yml` runs on pushes touching `plugins/`. `OVARO_REMOTE_TRUST_NETWORK` lets a container's network use
  the remote API (published only on 127.0.0.1). v0.1.0 was released by the earlier workflow (installers, Pages live);
  its Docker images come with the next version.
- 2026-12-06 – **0.1.0 released**: public repository Chris2011/ovaro, GitHub Pages from Actions (`DEPLOY_PAGES`), 0.1.0
  dated in CHANGELOG.md (as `npm run bump` would after the release). The plugin packages stay unreleased for now.
- 2026-12-05 – **Webhooks** (P12): built-in plugin `webhooks` (package developer): POST JSON on chosen domain events
  (event, workspace, task/project by name), optional HMAC-SHA256 signature `X-Ovaro-Signature`, test ping, the latest
  calls; https only (http to localhost); kept in plugin storage per workspace (not shared by team sync); commands
  `remote: false`, so neither the AI nor the remote API can point the workspace's events elsewhere. Calls go from the
  browser – receivers need CORS. `task.created` of a task without a name (as "Add task" makes it) waits for its
  name (`createNameWait`, at most a minute); one deleted before it got a name is never announced.
- 2026-12-05 – **Plugin packages** (P12): `plugins/<id>/` (package.json with `ovaro` field, src/index.ts, Vue SFCs,
  i18n, README, CHANGELOG); `scripts/build-plugins.mjs` builds them with Vite's library mode into
  `public/plugins/<id>/` and writes `catalog.json` (generated, not in git) – `vue`, `@/plugin-api`, `@/shared/ui` are
  shimmed to `globalThis.Ovaro` (now with `api`), other `@/…` imports fail. Pomodoro and Celebrations are packages;
  workflow `plugin-release.yml` (tag `<id>-v<version>`, zip); the guide `plugins/README.md`; the portal shows their
  READMEs. `dev`, `build`, the test servers and Pages build the packages first.
- 2026-12-05 – **Install after consent** (P12): a plugin is a folder with `manifest.json` (read without running code)
  and its module; `plugins.inspect` → `PluginConsent` dialog (name, version, author, source, permissions) →
  `plugins.install {url, expect}` refuses a changed manifest (`plugin.changed`) and a module whose manifest differs or
  asks for more (`plugin.mismatch`); `main` must lie inside the folder. Single `.js` files install with a warning;
  `plugins.installFile` takes the file from the page (no picker of its own). Pomodoro and Celebrations are folders now;
  the portal shows the rights.
- 2026-12-05 – **Docs, pictures, plugin portal, GitHub Actions**: README split like Shap3D.ai/Tonwerk (short README,
  user wiki in `docs/wiki/`, a picture per plugin README); `npm run screenshots` (sample workspace opened as a backup,
  Ovi's hints dismissed); `portal/` with `scripts/plugin-catalog.mjs` (generated data, not in git), install links
  fill in the address on the Plugins page; `.github/workflows/ci.yml` and `release.yml` (Tonwerk's, plus Shap3D.ai's
  desktop job, Pages with app and portal). Fixes found by the pictures: the strategy map lost goal names (a truncated
  line in a fixed-height flex card shrank to nothing), percentages wrapped, the task pane showed the browser's file
  input. Service worker, manifest and catalog urls work under a sub path. Workflows not run on GitHub yet.
- 2026-12-04 – **Instant updates** (P14, ADR-008): sync server `POST /hooks/<key>` (no token, key = secret) signals
  `GET /hooks/<key>/events` (member token), no content passed on, nothing stored; `issue-sync.setHook` (server from the
  account's relay or an invite code), `createHookListener` syncs a live project 2 s after its last signal. Hint per
  service where the address goes. Not tried against real webhooks.
- 2026-12-04 – **Sync all; Asana keep syncing** (P14): `asana-sync.syncAll` (linked projects with the sync on sync,
  unlinked ones are mirrored; summed report via `addReport`), `asana-sync.pull` takes `auto`; sync off =
  `source.paused` (`asana-sync.markPaused`): no auto sync, no live push, deletions held (`heldByPause`).
  `issue-sync.syncAll` (live projects; one failure does not stop the rest). Not tried against real accounts.
- 2026-12-04 – **Assignees, milestones, comments** (P14, ADR-008): `IssueValues` gains `assignee` (service person id)
  and `milestone` (title); `Links.people` maps service people to users (found by name or new profile),
  milestones are sections (`Known` holds unknown people/sections at their base). Comments: `commentWork` reads
  only issues whose `updatedAt` moved, `Links.comments` remembers both directions; add-only. Providers gain
  `milestones`, `comments`, `comment`. Import now runs the first sync. Not tried against real accounts.
- 2026-12-03 – **Jira relay** (P14, ADR-008): sync server `POST /relay` (member or admin token; https only, hosts
  `*.atlassian.net` + `OVARO_RELAY_HOSTS`, header allowlist, no redirects; refusals in `X-Ovaro-Relay-Error`);
  `issue-sync` Jira accounts take a team-sync invite code (`Connection.relay`, `relayed` fetch). Host check in
  `server/relay.ts`. Not tried against a real Jira site.
- 2026-12-03 – **Repositories and tickets** (P14, ADR-008): plugin `issue-sync` (providers GitHub, GitLab, Bitbucket,
  Jira; engine with three-way merge, `planSync`/`applyIncoming`; import with "keep syncing", `Project.source.paused`);
  core: `ProjectView.when` (tab only for some projects), sidebar groups "Synced with …".
- 2026-12-03 – **Paste a list**: `OvInlineText` splits a multi-line paste where a `lines` listener takes the rest
  (`shared/ui/pastedLines.ts`, list marks stripped); new command `task.createMany` (one undo step); used by List rows,
  subtask rows and the add-subtask field.
- 2026-12-03 – **Complete subtasks too**: the completion toast of a single task with open subtasks (every depth) gets an
  extra button that completes them through `task.bulkUpdate`; toasts got an optional `extra` step (`runToastExtra`
  keeps the toast and its Restore).
- 2026-12-03 – **Sidebar sort and filter**: favorites and projects sorted by name (`shell/sidebarSort.ts`), setting
  `sidebarSort` with command `app.setSidebarSort` (name, newest, added), sort menu next to Projects; the filter above
  both lists also searches favorites.
- 2026-12-03 – **Sync server and desktop app** (P13, ADR-007): `server/` (Node 22 without dependencies: HTTP + SSE,
  one JSON file per workspace, admin token, invite tokens as SHA-256 hashes, per-path check of "before" values);
  core: `History.committed` / `applyRemote` (waits while a command runs), `WorkspaceService.onPatches|applyRemote|adopt`;
  plugin `team-sync` (upload, invite codes, join, offline queue, refused values win and are reported). Desktop app with
  Tauri in `src-tauri/` (own identifier and icons, `npm run desktop`, `desktop:build`); no service worker there.
- 2026-12-03 – **Patch undo** (P13, ADR-006): `History` keeps patches (`src/commands/patches.ts`: `diff` with deep
  equality, `applyPatches` into the reactive store) instead of two document clones; undo leaves changes elsewhere
  alone (silent system changes survive). 10 000 tasks: ~64 ms per step instead of ~260 ms, memory only for what changed.
- 2026-12-03 – **Timesheet approvals, PWA, Asana attachments and subtask order** (P7/P12/P13): `Workspace.timesheets`
  (`timesheet.submit|reopen|decide`, time entries of a week handed in are locked, Approvals tab, storage weeks move
  once with a silent command); PWA: `public/manifest.webmanifest`, icons in `public/icons`, `public/sw.js`
  (navigation network-first with cached fallback, `/assets/` cache-first, other sites never), registered in
  production only (`src/app/pwa.ts`). Asana: subtask order (`links.order["t:<id>"]`, `setParent` with position),
  attachments (`links.attachments`, multipart upload, Asana's as links). Left: sync server, patch undo, desktop app.
- 2026-12-03 – **Stories, plugin flows, Asana nearly 1:1** (P12): Storybook gets pinia and i18n and a sample workspace
  (`.storybook/storyApp.ts`), stories for the seven task widgets; E2E `flows.spec.ts` (a rule completes new tasks,
  board rows). Asana: order of tasks and sections merged (`links.order`, `mergeOrder`, conflicts `taskOrder` /
  `sectionOrder`), followers (only added on pull) and my like as merge keys, comments deleted either side, new fields
  and options created in Asana (`refused:<id>` remembers a 402). Still not synced: attachments, task order of
  subtasks.
- 2026-12-03 – **Known gaps closed** (P6/P7/P12): `undoable: 'silent'` (History `transact(…, silent)`) for changes the
  app makes itself – `inbox.record`, `dashboard.ensure`, `portfolio.importValues`; portfolio values in
  `Portfolio.values` (`portfolio.setFieldValue`); forms emit `form.submitted` through `ctx.workspace.emit`; rule
  `elseActions` (engine `branchFor`, `Match.branch`, `RuleActions.vue`); bundles (`Workspace.bundles`,
  `Rule.bundleId`, `templates/bundle.ts`, `bundle.*` commands, Bundles page); proofing (`Attachment.annotations`,
  `attachment.annotate` makes a subtask, `ProofingDialog`); `registerCustomizeSection` with rules and bundles blocks;
  Asana sync of dependencies, project colour/description (`names["<id>#color|notes"]`), edited comments
  (`names["story:<id>"]`). Page fade became a CSS animation (an out-in transition stalled without animation frames).
  E2E: every page, proofing. Still open: Storybook stories for task widgets (they need the app's store), Asana task
  and section order, followers sent, likes, attachments, custom field definitions.
- 2026-12-02 – **Customize, Share, "+ field", add menu** (P1): core `ProjectCustomize` (fields via `project.addField`
  with index/remove, tabs via `project.setViews`) and `ProjectShare` (`project.update` privacy, `project.setMembers`,
  copy link) open from `ProjectHeader`; `AddFieldPopover` (library or `field.create` with options) in the plugin API,
  used by the List's new last column; `ViewToolbar addMenu` emits `addSection`/`addMilestone` (List, Board);
  `AssigneePicker` got a `trigger` slot and `exclude`. New E2E `test/e2e/project.spec.ts`. Not in the panel yet:
  rules and apps of plugins (no slot), section order.
- 2026-12-02 – **Motion, Ctrl+Enter, select width** (P1): soft motion everywhere – base transitions for everything
  clickable (`styles.css`), keyframes `ov-fade-in`/`ov-fade-up`, page transition in `App.vue` keyed per route and id,
  task pane slides in, sidebar slides, rows and cards fade in, chevrons rotate, the start skeleton fades out; all off
  under prefers-reduced-motion. `task.completeOpen` (Mod+Enter) only with the new setting `completeShortcut`
  (`app.setCompleteShortcut`, off by default) and never while typing. `OvSelect` sizes to its value
  (`field-sizing: content`).
- 2026-12-02 – **Skeletons, safe Asana sync, section counts** (P1/P12): `OvSkeleton`/`OvSkeletonRows` in the library,
  `AppSkeleton` (shell) mounted by `main.ts` until `startApp` resolves; restore toast `OvAlert tone="inverse"` with a
  seconds countdown, 30 s; `SectionCount` (core, plugin API) in front of list sections and board columns with
  `TaskGroup.hiddenDone`; confirm before `section.delete` (which now emits `section.updated`); comment preview on
  hover; setting `defaultView` (`app.setDefaultView`, default list). Asana sync rebuilt on a three-way merge
  (`asana-sync/merge.ts`): per value against the last-sync snapshot, conflicts in `links.conflicts` shown on the
  sync page (`asana-sync.conflicts`, `asana-sync.resolve`), push re-reads each task before changing it, deletions
  only when Asana did not change the task, sections deleted both ways, tags and parent moves sent, one job at a time,
  links saved per created item. Not yet synced: task order, section order, project colour/description, followers
  (only added from Asana), dependencies, likes, attachments, comment edits. A broad `oxfmt .` reformatted Markdown and
  configs outside src/test/scripts (wiki headers repaired).
- 2026-12-02 – **Planning features from the Asana changelog** (P7/P10): researched Asana's 2025–26 release notes
  (timeline got little; dependencies, rollups, board and list did). Built: `shiftPlan` moved to the core
  (`src/workspace/schedule.ts`, in the plugin API) with the core command `task.shift` (replaces `view-gantt.shift`);
  `ShiftDialog` lists the tasks that would move (current → new dates, days) before Timeline/Gantt shift them – move
  all, only this task, cancel. `task.rollupDates` + `queries.subtaskSpan/outsideParent`: "Dates from subtasks" in
  the task pane, a flag on subtasks outside their parent. Find task in Timeline and Gantt (Gantt keeps the parents of
  hits). Board rows (swimlanes) by assignee or enum field (`lanes.ts`, `BoardCell`, `BoardColumnHeader`; a drop
  into a row moves the card and sets the person/option – two undo steps). List "Expand/collapse subtasks" saved in the
  view options. ViewToolbar takes a default slot. Timeline/Gantt translate section names. Left out: "maintain
  buffer" setting, warning when clearing a date in a chain, automatic rollups, workload out-of-office, AI features.

- 2026-12-02 – **Live push to Asana, tooltips, sidebar star** (P1/P12): new domain events `project.updated` and
  `section.updated` (create/update). asana-sync collects the linked projects a change touches and pushes ~1.2 s later
  (`pushLive`, option `livePush`, default on): task changes as before, plus renamed projects/sections (`links.names`,
  set on pull and push; old links get today's names as synced on start) and deleted tasks (`task.deleted` →
  `DELETE /tasks/{gid}`, links of the subtree dropped via snapshot parents; undone before the push → not deleted).
  Project or section deletes are not pushed on purpose. `OvTooltipHost` (one delegated tooltip for `aria-label` on
  icon-only controls, `title`, `data-tip`); `OvIcon filled`; star per project in the sidebar, outlined/filled.
  Not tried against the live Asana API (would change the user's data) – covered by plan tests.

- 2026-12-02 – **Favourites from Asana, project filters** (P1/P12): asana-sync reads `/users/me/favorites`
  (resource_type project) and stars linked projects (`asana-sync.applyFavorites`, undoable, only adds) on every pull
  and with `asana-sync.importFavorites` for older mirrors. Projects page: all / favourites / mine (owner or member),
  team, active/archived, count, star per row; sidebar project list with a filter field from 8 projects on.

- 2026-12-02 – **Smooth long lists, celebration, move to project, drop to nest** (P1/P11): scroll jank came from every
  closed `OvPopover`/`OvInfoTip` measuring itself on each scroll (`useElementBounding`, ~1 500 per 400 rows) – now
  `useAnchorRect` measures only while open; the autosave's deep watch walked the whole document on every change (a
  rename took ~120 ms, now ~25 ms) – it listens to `history.changed` now; comment counts are counted once per list.
  Rows show their number ("2.1"), sections a count badge. `task.complete` → core toast with **Restore**
  (`src/task/completionToast.ts`, one per command, `Toast.action`), Ovi mood `cheering` with CSS confetti
  (`OviConfetti.vue`), `OvCheck` pops, popovers fade in, a completed row slides out (all off with reduced motion).
  `task.moveToProject` (ids, projectId, sectionId?, fromProjectId?) with `ProjectPicker` in the task pane and the
  list's bulk bar; dropping a row onto the middle of another runs `task.setParent`, between rows a subtask becomes a
  task again. Measured: `content-visibility: auto` on rows made it slower here, so not used.

- 2026-12-02 – **Field values into copies** (P12): `asana-sync.importCsvFields` takes `projectId` (match rows by task
  and parent task name in a copy of the exported project, same names in order) and `columns`; same-named columns
  fill one field (first filled cell wins); new fields are library fields so all projects share them. Used to put
  Priorität, Aufwand and Mood of the five premium projects onto their 1:1 backup projects.

- 2026-12-02 – **Hub opens its first entry, subtask levels, indentation** (P3/P4): a click on a rail hub opens the
  hub's first sidebar entry (core entries moved to `src/shell/slots.ts`, `hubItems`; on phones the sidebar stays
  open). Workspace setting `settings.subtaskDepth` (default 10, 1–50, Settings → Subtask levels, command
  `workspace.setSubtaskDepth`): `task.create`/`task.setParent` refuse deeper trees (`task.tooDeep`); lowering it moves
  deeper subtasks up to the deepest allowed level right after their ancestor, in order, nothing deleted, one undo
  step (`src/workspace/subtaskDepth.ts`). List rows indent 28 px per level with guide lines; the task pane shows all
  subtask levels as an indented tree (Enter adds a sibling on the same level). Imports and the Asana pull do not
  check the limit.

- 2026-12-02 – **Premium field values from Asana's CSV export** (P12): the Asana API hides custom fields (and their
  values) from free plans – also for formerly paid projects; Asana's own "Export project as CSV" still has them.
  `asana-sync.importCsvFields` reads that file, matches rows by "Task ID" to mirrored tasks, finds fields by name in
  the project or creates them (type guessed: number, date, enum, text) and sets the values in one undo step; a pull
  keeps values of fields not linked to Asana. CSV parser moved to `src/shared/csv.ts` (plugin API). Run on "ToDos - Premium":
  137/137 tasks, 4 fields (Priorität, Aufwand, Mood, a second "Priorität" → "Priorität (2)"), 145 values. E2E quick-add test fixed (reload raced the autosave, stale locator).

- 2026-12-02 – **Import & export page** (P9): `/data` with "Export everything" / "Import everything", one project in Ovaro
  format (`.ovaro`, `format: 'ovaro-project'`) or the common API JSON, CSV, calendar; every Ovaro import shows a
  comparison first (new, changed with fields, completed/reopened, only here → delete?, same) and applies the chosen
  parts as one undo step (`src/formats/diff.ts`). Project menu "Import & export …".

- 2026-12-02 – **No demo data, Asana sync** (P9/P12): the app starts empty; demo data of early builds is removed on load
  (only the demo's own things). New plugin `asana-sync`: personal access token, mirror a project (sections, all levels
  of subtasks, comments, tags, custom fields incl. premium ones, people) with a source badge, two-way sync (last change
  wins, never deletes in Asana), automatic sync, create Ovaro projects in Asana, full JSON backup of all projects
  (with field definitions and tags). Not yet run against a real account (needs the user's token).

- 2026-12-01 – **Big bang** (P0–P12): core, shell, task pane, list/board/calendar/timeline/gantt, inbox, overview, files, note,
  messages, status updates, AI helpers and teammates, Ovi, command bar, external plugins with a catalog. Built by the main
  session and parallel agents per plugin group; each plugin with en/de texts, changelog and unit tests for its logic.
- 2026-12-01 – **Start** (P0): researched the reference product (logged in, free plan; navigation 2026: rail with Work,
  Workflow, Strategy, Knowledge, People, More; Create menu: Task, Project, Page, Message, Portfolio, Goal, Table,
  Invite), wrote the inventory and this plan, copied Tonwerk's core, drafted the workspace model.
