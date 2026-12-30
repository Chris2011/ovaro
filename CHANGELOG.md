# Changelog

All notable changes to Ovaro, for users – newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the versions [Semantic Versioning](https://semver.org/).
Until 1.0 every minor version may bring larger changes.

The built-in plugins (`src/plugins/builtin/<id>/`) have their own version numbers. A plugin's version only goes up
when the plugin itself changes – new features raise the minor version, fixes and translations the patch version. The
new version is given in brackets at the entry, e.g. _(Board view 1.1.0)_; every plugin has its own changelog with the
details (linked in the table below).

**Releasing** (see [CONTRIBUTING.md](CONTRIBUTING.md#releases)): every change raises the versions of the app and of
the plugins it touches (`npm run bump`).

| Version                   | Date       | In one sentence                                                                                                    |
| ------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------ |
| [0.9.1](#091--unreleased) | –          | `npm run dev:mine` (your own Ovaro with data that stays), resizable sidebar, project menu on right click           |
| [0.9.0](#090--2026-12-10) | 2026-12-10 | Attach files of any kind – kept in a file storage (S3 or the server), not in the database; the desktop app is back |
| [0.8.0](#080--2026-12-10) | 2026-12-10 | Search the plugins; the search finds the open project's tasks first; link issues with `#gh`, `#gl`, `#bb`          |
| [0.7.0](#070--2026-12-09) | 2026-12-09 | A synced project says whether it is connected right now, with a button to connect again                            |
| [0.6.1](#061--2026-12-09) | 2026-12-09 | Locally, `npm run dev` shows the workspaces your browser kept from before the server                               |
| [0.6.0](#060--2026-12-09) | 2026-12-09 | Split view: two projects side by side – drag tasks and sections from one into the other                            |
| [0.5.1](#051--2026-12-08) | 2026-12-08 | A synced project says that changes here also change the original                                                   |
| [0.5.0](#050--2026-12-08) | 2026-12-08 | The Plugins page has two tabs: Installed and Available                                                             |
| [0.4.1](#041--2026-12-08) | 2026-12-08 | `npm run dev` shows Ovaro locally like the demo – no server, no sign-in                                            |
| [0.4.0](#040--2026-12-07) | 2026-12-07 | Server first: your workspaces on the Ovaro server with PostgreSQL, sign-in with Google, task numbers and # links   |
| [0.3.0](#030--2026-12-07) | 2026-12-07 | Fewer plugins: what belongs together is one plugin now                                                             |
| [0.2.0](#020--2026-12-06) | 2026-12-06 | A lean core, the plugin portal with installable plugins, and a demo on the web                                     |
| [0.1.0](#010--2026-12-06) | 2026-12-06 | Tasks, projects and their views, goals, automation, pages and a local AI – all in the browser                      |

Plugin versions per app version (**bold** = new version, plain = unchanged, – = not there yet):

| Plugin                                                                                         | 0.1.0     | 0.2.0                   | 0.3.0                   | 0.4.0                   | 0.4.1               | 0.5.0                   | 0.5.1               | 0.6.0               | 0.6.1               | 0.7.0                   | 0.8.0                   | 0.9.0                   | 0.9.1                   |
| ---------------------------------------------------------------------------------------------- | --------- | ----------------------- | ----------------------- | ----------------------- | ------------------- | ----------------------- | ------------------- | ------------------- | ------------------- | ----------------------- | ----------------------- | ----------------------- | ----------------------- |
| [AI assistant](src/plugins/builtin/ai-assistant/CHANGELOG.md) (`ai-assistant`)                 | **1.1.0** | **1.1.1**               | 1.1.1                   | 1.1.1                   | 1.1.1               | 1.1.1                   | 1.1.1               | 1.1.1               | 1.1.1               | 1.1.1                   | 1.1.1                   | 1.1.1                   | 1.1.1                   |
| [AI helpers](plugins/ai-assists/CHANGELOG.md) (`ai-assists`)                                   | **1.0.0** | **1.1.0** (installable) | 1.1.0 (installable)     | 1.1.0 (installable)     | 1.1.0 (installable) | 1.1.0 (installable)     | 1.1.0 (installable) | 1.1.0 (installable) | 1.1.0 (installable) | 1.1.0 (installable)     | 1.1.0 (installable)     | 1.1.0 (installable)     | 1.1.0 (installable)     |
| [Example plugin](src/plugins/builtin/example/CHANGELOG.md) (`example`, dev builds only)        | **1.0.0** | **1.0.1**               | 1.0.1                   | 1.0.1                   | 1.0.1               | 1.0.1                   | 1.0.1               | 1.0.1               | 1.0.1               | 1.0.1                   | 1.0.1                   | 1.0.1                   | 1.0.1                   |
| FAQ (`faq`)                                                                                    | **1.0.0** | **1.0.1**               | in `guide`              | in `guide`              | in `guide`          | in `guide`              | in `guide`          | in `guide`          | in `guide`          | in `guide`              | in `guide`              | in `guide`              | in `guide`              |
| CSV import & export (`format-csv`)                                                             | **1.0.0** | **1.0.1**               | in `import-export`      | in `import-export`      | in `import-export`  | in `import-export`      | in `import-export`  | in `import-export`  | in `import-export`  | in `import-export`      | in `import-export`      | in `import-export`      | in `import-export`      |
| Calendar export (.ics) (`format-ical`)                                                         | **1.0.0** | **1.1.0** (installable) | in `more-formats`       | in `more-formats`       | in `more-formats`   | in `more-formats`       | in `more-formats`   | in `more-formats`   | in `more-formats`   | in `more-formats`       | in `more-formats`       | in `more-formats`       | in `more-formats`       |
| JSON import & export (`format-json`)                                                           | **1.0.0** | **1.0.1**               | in `import-export`      | in `import-export`      | in `import-export`  | in `import-export`      | in `import-export`  | in `import-export`  | in `import-export`  | in `import-export`      | in `import-export`      | in `import-export`      | in `import-export`      |
| Backup (.ovaro) (`format-ovaro`)                                                               | **1.0.0** | **1.0.1**               | in `import-export`      | in `import-export`      | in `import-export`  | in `import-export`      | in `import-export`  | in `import-export`  | in `import-export`  | in `import-export`      | in `import-export`      | in `import-export`      | in `import-export`      |
| Trello import (`format-trello`)                                                                | **1.0.0** | **1.1.0** (installable) | in `more-formats`       | in `more-formats`       | in `more-formats`   | in `more-formats`       | in `more-formats`   | in `more-formats`   | in `more-formats`   | in `more-formats`       | in `more-formats`       | in `more-formats`       | in `more-formats`       |
| [Forms and workflow](plugins/forms/CHANGELOG.md) (`forms`)                                     | **1.0.0** | **1.1.0** (installable) | **1.2.0**               | 1.2.0                   | 1.2.0               | 1.2.0                   | 1.2.0               | 1.2.0               | 1.2.0               | 1.2.0                   | 1.2.0                   | **1.3.0**               | 1.3.0                   |
| [Goals and portfolios](plugins/goals/CHANGELOG.md) (`goals`)                                   | **1.0.0** | **1.1.0** (installable) | **1.2.0**               | 1.2.0                   | 1.2.0               | 1.2.0                   | 1.2.0               | 1.2.0               | 1.2.0               | 1.2.0                   | 1.2.0                   | 1.2.0                   | 1.2.0                   |
| [Help and Ovi](src/plugins/builtin/guide/CHANGELOG.md) (`guide`)                               | **1.0.0** | **1.0.1**               | **1.1.0**               | **1.1.1**               | 1.1.1               | 1.1.1                   | 1.1.1               | 1.1.1               | 1.1.1               | 1.1.1                   | 1.1.1                   | 1.1.1                   | 1.1.1                   |
| [Import and export](src/plugins/builtin/import-export/CHANGELOG.md) (`import-export`)          | –         | –                       | **1.0.0**               | 1.0.0                   | 1.0.0               | **1.0.1**               | 1.0.1               | 1.0.1               | 1.0.1               | 1.0.1                   | 1.0.1                   | **1.0.2**               | 1.0.2                   |
| [Home](src/plugins/builtin/home/CHANGELOG.md) (`home`)                                         | **1.0.0** | **1.0.1**               | 1.0.1                   | 1.0.1                   | 1.0.1               | 1.0.1                   | 1.0.1               | 1.0.1               | 1.0.1               | 1.0.1                   | 1.0.1                   | 1.0.1                   | 1.0.1                   |
| [Inbox](src/plugins/builtin/inbox/CHANGELOG.md) (`inbox`)                                      | **1.0.0** | **1.0.1**               | 1.0.1                   | 1.0.1                   | 1.0.1               | 1.0.1                   | 1.0.1               | 1.0.1               | 1.0.1               | 1.0.1                   | 1.0.1                   | 1.0.1                   | 1.0.1                   |
| [Languages](src/plugins/builtin/languages/CHANGELOG.md) (`languages`)                          | **1.0.2** | **1.0.3**               | 1.0.3                   | **1.0.4**               | 1.0.4               | 1.0.4                   | 1.0.4               | 1.0.4               | 1.0.4               | 1.0.4                   | 1.0.4                   | 1.0.4                   | 1.0.4                   |
| [Messages](src/plugins/builtin/messages/CHANGELOG.md) (`messages`)                             | **1.0.0** | **1.0.1**               | 1.0.1                   | 1.0.1                   | 1.0.1               | 1.0.1                   | 1.0.1               | 1.0.1               | 1.0.1               | 1.0.1                   | 1.0.1                   | 1.0.1                   | 1.0.1                   |
| [More formats](plugins/more-formats/CHANGELOG.md) (`more-formats`)                             | –         | –                       | **1.0.0** (installable) | 1.0.0 (installable)     | 1.0.0 (installable) | 1.0.0 (installable)     | 1.0.0 (installable) | 1.0.0 (installable) | 1.0.0 (installable) | 1.0.0 (installable)     | 1.0.0 (installable)     | 1.0.0 (installable)     | 1.0.0 (installable)     |
| [Pages](plugins/pages/CHANGELOG.md) (`pages`)                                                  | **1.0.0** | **1.1.0** (installable) | 1.1.0 (installable)     | 1.1.0 (installable)     | 1.1.0 (installable) | 1.1.0 (installable)     | 1.1.0 (installable) | 1.1.0 (installable) | 1.1.0 (installable) | 1.1.0 (installable)     | 1.1.0 (installable)     | 1.1.0 (installable)     | 1.1.0 (installable)     |
| Portfolios (`portfolios`)                                                                      | **1.0.0** | **1.1.0** (installable) | in `goals`              | in `goals`              | in `goals`          | in `goals`              | in `goals`          | in `goals`          | in `goals`          | in `goals`              | in `goals`              | in `goals`              | in `goals`              |
| [Remote control](src/plugins/builtin/remote-api/CHANGELOG.md) (`remote-api`, development only) | **1.1.0** | **1.1.1**               | 1.1.1                   | 1.1.1                   | 1.1.1               | 1.1.1                   | 1.1.1               | 1.1.1               | 1.1.1               | 1.1.1                   | 1.1.1                   | 1.1.1                   | 1.1.1                   |
| [Reporting](plugins/reporting/CHANGELOG.md) (`reporting`)                                      | **1.0.0** | **1.1.0** (installable) | 1.1.0 (installable)     | 1.1.0 (installable)     | 1.1.0 (installable) | 1.1.0 (installable)     | 1.1.0 (installable) | 1.1.0 (installable) | 1.1.0 (installable) | 1.1.0 (installable)     | 1.1.0 (installable)     | 1.1.0 (installable)     | 1.1.0 (installable)     |
| [Rules](src/plugins/builtin/rules/CHANGELOG.md) (`rules`)                                      | **1.0.0** | **1.0.1**               | 1.0.1                   | 1.0.1                   | 1.0.1               | 1.0.1                   | 1.0.1               | 1.0.1               | 1.0.1               | 1.0.1                   | 1.0.1                   | 1.0.1                   | 1.0.1                   |
| [Status updates](src/plugins/builtin/status-updates/CHANGELOG.md) (`status-updates`)           | **1.0.0** | **1.0.1**               | 1.0.1                   | 1.0.1                   | 1.0.1               | 1.0.1                   | 1.0.1               | 1.0.1               | 1.0.1               | 1.0.1                   | 1.0.1                   | 1.0.1                   | 1.0.1                   |
| [Tables](plugins/tables/CHANGELOG.md) (`tables`)                                               | **1.0.0** | **1.1.0** (installable) | 1.1.0 (installable)     | 1.1.0 (installable)     | 1.1.0 (installable) | 1.1.0 (installable)     | 1.1.0 (installable) | 1.1.0 (installable) | 1.1.0 (installable) | 1.1.0 (installable)     | 1.1.0 (installable)     | 1.1.0 (installable)     | 1.1.0 (installable)     |
| [Templates](src/plugins/builtin/templates/CHANGELOG.md) (`templates`)                          | **1.0.0** | **1.0.1**               | 1.0.1                   | 1.0.1                   | 1.0.1               | 1.0.1                   | 1.0.1               | 1.0.1               | 1.0.1               | 1.0.1                   | 1.0.1                   | 1.0.1                   | 1.0.1                   |
| [Board view](src/plugins/builtin/view-board/CHANGELOG.md) (`view-board`)                       | **1.0.0** | **1.0.1**               | 1.0.1                   | 1.0.1                   | 1.0.1               | 1.0.1                   | 1.0.1               | 1.0.1               | 1.0.1               | 1.0.1                   | 1.0.1                   | 1.0.1                   | 1.0.1                   |
| [Calendar view](src/plugins/builtin/view-calendar/CHANGELOG.md) (`view-calendar`)              | **1.0.0** | **1.0.1**               | 1.0.1                   | 1.0.1                   | 1.0.1               | 1.0.1                   | 1.0.1               | 1.0.1               | 1.0.1               | 1.0.1                   | 1.0.1                   | 1.0.1                   | 1.0.1                   |
| [Files](src/plugins/builtin/view-files/CHANGELOG.md) (`view-files`)                            | **1.0.0** | **1.0.1**               | 1.0.1                   | 1.0.1                   | 1.0.1               | 1.0.1                   | 1.0.1               | 1.0.1               | 1.0.1               | 1.0.1                   | 1.0.1                   | **1.1.0**               | 1.1.0                   |
| Gantt view (`view-gantt`)                                                                      | **1.0.0** | **1.1.0** (installable) | in `view-timeline`      | in `view-timeline`      | in `view-timeline`  | in `view-timeline`      | in `view-timeline`  | in `view-timeline`  | in `view-timeline`  | in `view-timeline`      | in `view-timeline`      | in `view-timeline`      | in `view-timeline`      |
| [List view](src/plugins/builtin/view-list/CHANGELOG.md) (`view-list`)                          | **1.0.0** | **1.0.1**               | 1.0.1                   | 1.0.1                   | 1.0.1               | 1.0.1                   | 1.0.1               | **1.1.0**           | 1.1.0               | 1.1.0                   | **1.1.1**               | 1.1.1                   | 1.1.1                   |
| [Project note](src/plugins/builtin/view-note/CHANGELOG.md) (`view-note`)                       | **1.0.0** | **1.0.1**               | 1.0.1                   | 1.0.1                   | 1.0.1               | 1.0.1                   | 1.0.1               | 1.0.1               | 1.0.1               | 1.0.1                   | 1.0.1                   | 1.0.1                   | 1.0.1                   |
| [Project overview](src/plugins/builtin/view-overview/CHANGELOG.md) (`view-overview`)           | **1.0.0** | **1.0.1**               | 1.0.1                   | 1.0.1                   | 1.0.1               | 1.0.1                   | 1.0.1               | 1.0.1               | 1.0.1               | 1.0.1                   | 1.0.1                   | 1.0.1                   | 1.0.1                   |
| [Timeline and Gantt](plugins/view-timeline/CHANGELOG.md) (`view-timeline`)                     | **1.0.0** | **1.1.0** (installable) | **1.2.0**               | 1.2.0                   | 1.2.0               | 1.2.0                   | 1.2.0               | 1.2.0               | 1.2.0               | 1.2.0                   | 1.2.0                   | 1.2.0                   | 1.2.0                   |
| Workflow view (`view-workflow`)                                                                | **1.0.0** | **1.1.0** (installable) | in `forms`              | in `forms`              | in `forms`          | in `forms`              | in `forms`          | in `forms`          | in `forms`          | in `forms`              | in `forms`              | in `forms`              | in `forms`              |
| [Workload](plugins/workload/CHANGELOG.md) (`workload`)                                         | **1.0.0** | **1.1.0** (installable) | 1.1.0 (installable)     | 1.1.0 (installable)     | 1.1.0 (installable) | 1.1.0 (installable)     | 1.1.0 (installable) | 1.1.0 (installable) | 1.1.0 (installable) | 1.1.0 (installable)     | 1.1.0 (installable)     | 1.1.0 (installable)     | 1.1.0 (installable)     |
| [Time tracking](plugins/time-tracking/CHANGELOG.md) (`time-tracking`)                          | **1.0.0** | **1.1.0** (installable) | **1.2.0**               | **1.2.1** (installable) | 1.2.1 (installable) | 1.2.1 (installable)     | 1.2.1 (installable) | 1.2.1 (installable) | 1.2.1 (installable) | 1.2.1 (installable)     | 1.2.1 (installable)     | 1.2.1 (installable)     | 1.2.1 (installable)     |
| [Asana sync](plugins/asana-sync/CHANGELOG.md) (`asana-sync`)                                   | **1.0.0** | **1.1.0** (installable) | 1.1.0 (installable)     | **1.1.1** (installable) | 1.1.1 (installable) | **1.2.0** (installable) | 1.2.0 (installable) | 1.2.0 (installable) | 1.2.0 (installable) | **1.3.0** (installable) | **1.3.1** (installable) | **1.3.2** (installable) | **1.4.0** (installable) |
| Team sync (`team-sync`)                                                                        | **1.0.0** | **1.0.1**               | 1.0.1                   | in the core             | in the core         | in the core             | in the core         | in the core         | in the core         | in the core             | in the core             | in the core             | in the core             |
| [Repositories and tickets](plugins/issue-sync/CHANGELOG.md) (`issue-sync`)                     | **1.0.0** | **1.1.0** (installable) | 1.1.0 (installable)     | **1.2.0** (installable) | 1.2.0 (installable) | 1.2.0 (installable)     | 1.2.0 (installable) | 1.2.0 (installable) | 1.2.0 (installable) | **1.3.0** (installable) | **1.4.0** (installable) | 1.4.0 (installable)     | **1.5.0** (installable) |
| [Miro boards](plugins/miro/CHANGELOG.md) (`miro`)                                              | –         | –                       | –                       | –                       | –                   | –                       | –                   | –                   | –                   | –                       | –                       | –                       | **1.0.0** (installable) |
| [Webhooks](plugins/webhooks/CHANGELOG.md) (`webhooks`)                                         | **1.0.0** | **1.1.0** (installable) | 1.1.0 (installable)     | **1.1.1** (installable) | 1.1.1 (installable) | 1.1.1 (installable)     | 1.1.1 (installable) | 1.1.1 (installable) | 1.1.1 (installable) | 1.1.1 (installable)     | 1.1.1 (installable)     | 1.1.1 (installable)     | 1.1.1 (installable)     |

## [0.9.1] – Unreleased

### Added

- **Your own Ovaro on this computer:** `npm run dev:mine` starts its database, the server and the app at once, without a
  sign-in and with every plugin, Asana sync included. What you do there stays, unlike in the demo of `npm run dev`.
- **Resizable sidebar:** drag its right edge to make it wider or narrower (200–480 px), or focus the edge and use the
  arrow keys; a double click goes back to the normal width. Ovaro keeps the width.
- **Right click on a project** in the sidebar opens its menu – the same as behind "…" in the project header.
- **Restored Asana backups stay connected** _(Asana sync 1.4.0)_: opening a backup under Import & Export keeps the links
  to Asana, so the next sync brings only what changed since the backup. The Asana page counts the projects.
- **Merge sync conflicts** _(Asana sync 1.4.0)_: besides keeping Ovaro's or taking Asana's value, text, lists and single
  values can be merged. Each side shows only what changed – new, removed, moved – by name. What a sync did and every
  conflict are marked + added, − deleted or ~ changed, with their project.
- **Bring back a deleted or archived project** for 30 seconds, from the message that follows – with its sections, tasks
  and its place among the favourites.
- **Deleting a project asks first**, in a dialog. A project synced with Asana stays in Asana unless you tick "Also
  delete it in Asana" _(Asana sync 1.4.0)_ – before, its tasks were deleted there too.
- **Trello and Redmine** _(Repositories and tickets 1.5.0)_: the cards of a Trello board and the tickets of a Redmine
  project become tasks and stay in sync both ways – lists and versions as sections, with start and due dates and
  comments. Connect them under **More › GitHub, GitLab & co.**
- **Miro boards** _(Miro boards 1.0.0, a new plugin to install)_: shows a Miro board as a tab of a project.
- **Search projects** with <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>O</kbd> or Tab+G: the command bar opens with `#` and
  lists the projects.

### Changed

- `npm run dev` is only the demo again: it no longer shows workspaces a browser kept from before the server.
  `npm run dev:server` still offers to upload those.
- The command bar shows each kind in a section of its own – the open project's tasks, then projects, then tasks …
  Many matching tasks no longer push the projects out.
- Syncing repositories and tickets loses nothing when a call fails _(Repositories and tickets 1.5.0)_: the change goes
  out later, and one refused ticket no longer holds up the others.
- **"Connected" means connected** _(Asana sync 1.4.0, Repositories and tickets 1.5.0)_: a project synced with another
  app says so only while its sync is on and gets through, with the time of the last one. Otherwise it says
  "Disconnected from …" with **Turn sync on**, or what is wrong. The sidebar's "Synced with …" goes by the same.
- Sync conflicts with Asana _(Asana sync 1.4.0)_: **Keep in Ovaro** now sends nothing; next to it are **Sync to Asana**
  and **Sync to Ovaro**. What you keep stays listed on the Asana page and can be synced later. **Ignore** leaves both
  sides as they are and never asks again.
- Restoring an Asana backup also stars the projects that are favourites in Asana _(Asana sync 1.4.0)_.

## [0.9.0] – 2026-12-10

### Added

- **Attach files of any kind** _(Files 1.1.0)_: images, documents, videos – up to 1 GB each instead of 2 MB – with a
  progress bar; videos play and PDFs open in the browser. The Files tab filters by videos too.
- **A file storage:** files lie in an S3 bucket (Cloudflare R2, Hetzner, AWS …) or on the server; the database only
  refers to them. Those attached so far move there by themselves. Set-up: [Server](docs/wiki/server.md#attached-files).
- Files chosen in a form are attached to its task _(Forms 1.3.0)_.
- **The desktop app is back** for Windows, macOS and Linux: a window onto your Ovaro server, at every release. The
  sign-in goes through your browser.

### Changed

- A backup (`.ovaro`) still holds the attached files, up to 200 MB together _(Import and export 1.0.2)_. A backup of the
  **server** now has two parts: the database and the file storage.
- `compose.yaml` has a second volume, `ovaro-files`. Who runs the image without it mounts a volume at `/data/files` –
  or sets up a bucket –, otherwise attached files are lost with the container.

## [0.8.0] – 2026-12-10

### Added

- **Search the plugins.** More › Plugins has a search field for installed and available plugins.
- **The search knows where you are.** Inside a project, the command bar (Ctrl+K) lists that project's matching tasks
  and subtasks first, under “In this project”, then everything else.
- **Link GitHub, GitLab, Bitbucket and Jira issues** _(Repositories and tickets 1.4.0)_: type `#gh`, `#gl`, `#bb` or
  `#jira` in a description or comment and pick from your imported issues, grouped by project.
- **Deleting a task asks first** – with “Don't ask again” (Settings turn the question on again). Then a message counts
  down 30 seconds in which **Restore** brings the task back, in its place; after that it is gone for good, and Undo goes back no further. A sync with
  Asana waits those 30 seconds too _(Asana sync 1.3.1)_.
- The project groups in the sidebar fold up, and a project from another app carries that app's initials.
- Plugins with a page of their own have an **Open** button on the Plugins page.

### Changed

- The page that connects GitHub, GitLab, Bitbucket and Jira is under **More › GitHub, GitLab & co.** now and works like
  the Asana page: all repositories in one list, **Bring to Ovaro** and **Sync now** at the same place.

### Fixed

- Asana sync: nothing moves any more when you click to sync a project _(Asana sync 1.3.1)_.
- Deleting a task no longer says “That's not possible right now” although it worked.
- The list for `@` and `#` opens upwards in the comment field instead of dropping out of the window.
- Linked repositories show their whole name.
- Tabs no longer show a stray scroll bar at their right end.

## [0.7.0] – 2026-12-09

### Added

- **Connected or not?** _(Asana sync 1.3.0, Repositories and tickets 1.3.0)_: a synced project says under its name
  whether it is connected right now. If not, **Connect** leads to the sync's page; if the plugin is missing, off or
  out of date, a link leads to the plugins. Before, it always claimed to be synced.

### Fixed

- Asana sync: syncing one project no longer looks as if all were syncing – only its own button shows a spinner, the
  others stay usable. The connection is a tidy card now. _(Asana sync 1.3.0)_
- The filter field for projects in the sidebar was squashed and stuck out to the right when there are many projects.
- Workspaces a browser kept from before the server – in `npm run dev` or uploaded to the server – keep their links to
  Asana, GitHub and the like, so connecting again does not bring every project in twice. You connect again yourself:
  tokens are not taken along.

## [0.6.1] – 2026-12-09

### Fixed

- **Your old workspaces show again locally.** A browser that still holds the workspaces Ovaro kept before the
  server (0.4.0) – for example projects brought over from Asana – shows them in `npm run dev` instead of the sample
  workspace. Changes there are not stored. The demo on the web still shows only the sample.

## [0.6.0] – 2026-12-09

### Added

- **Split view** _(List view 1.1.0)_: the new button in a project's header opens a second project beside it (one
  above the other on a phone). In the List, drag a task or a whole section from one project into the other – it moves
  there with its tasks. Sections can now be dragged within a project too. Undo takes every move back.

## [0.5.1] – 2026-12-08

### Changed

- **Synced projects say so.** A project synced with Asana, GitHub, GitLab or Jira shows a line under its name:
  what you change here also changes the original there, and changes there come here.

## [0.5.0] – 2026-12-08

### Changed

- **Plugins: Installed and Available.** More › Plugins has two tabs: **Installed** switches the plugins on and off,
  **Available** lists the plugins you can add (Asana sync, time tracking, goals …) and takes an address or a file.
- **Asana backups open again** _(Asana sync 1.2.0, Import and export 1.0.1)_: a backup of the Asana sync plugin opens
  under Import & export as new projects – sections, tasks, subtasks, comments, fields, tags, people. Without the
  plugin, Ovaro no longer calls the file damaged but says which plugin opens it.
- Locally (`npm run dev`) plugins can be installed too; **Plugins** in the demo note opens that tab there – on the web
  it still opens the plugin portal.

## [0.4.1] – 2026-12-08

### Changed

- **Development:** `npm run dev` starts Ovaro locally like the demo on the web – the sample workspace in memory, every
  plugin built in, no server and no sign-in; a reload starts again. `npm run dev:server` works like production, with
  the Ovaro server and the sign-in. Production (the Docker image) always needs the server and the sign-in.

## [0.4.0] – 2026-12-07

### Changed

- **Server first.** Your workspaces live on the Ovaro server with its PostgreSQL database – nothing is kept in the
  browser any more, so you open the same work on every device. Run it with Docker (`compose.yaml`, e.g. on Coolify);
  the Docker image holds the server and the app.
- **Sign in** with Google – or any other OpenID Connect provider your server sets up. Ovaro keeps no passwords.
- **Working together is built in:** invite someone by adding them as a person with their e-mail address; their account
  then opens the workspace. Admins change roles and addresses, members invite, guests read. Changes of others come in
  live; when two people change the same value at once, the first one stays and the other one sees a note. Team sync
  and its invite codes are gone _(Team sync is part of the core)_.
- Jira calls and instant updates of repositories and tickets go through the Ovaro server _(Repositories and tickets
  1.2.0)_.
- The language is stored with your account _(Languages 1.0.4)_. Texts about where data is kept now name the Ovaro
  server _(Help and Ovi 1.1.1, Asana sync 1.1.1, Time tracking 1.2.1, Webhooks 1.1.1)_.
- The desktop app is paused until it can open an Ovaro server.

### Added

- **Task numbers and links:** every task has a number in its workspace (`#123`). In a description or comment `#`
  offers tasks and links one; the linked task lists where it is mentioned. The command bar finds `#123`.
- Workspaces this browser still holds from before can go to the server: **Upload to the server** (a note at the start,
  or the command bar). The copy in the browser is deleted only when you choose so.

## [0.3.0] – 2026-12-07

### Changed

- **Fewer plugins: what belongs together is one plugin now.** Timeline and Gantt are one plugin _(Timeline and Gantt
  1.2.0)_, the Pomodoro timer is part of time tracking _(Time tracking 1.2.0)_, portfolios are part of goals _(Goals
  and portfolios 1.2.0)_, the Workflow tab is part of forms _(Forms and workflow 1.2.0)_, and the calendar export and
  the Trello import are **More formats** _(More formats 1.0.0)_. Built in, CSV, JSON and the backup are **Import and
  export** _(Import and export 1.0.0)_, and the FAQ and Ovi are **Help and Ovi** _(Help and Ovi 1.1.0)_.
- An older plugin you installed keeps working. Once you install the plugin that holds it now, the older one goes by
  itself; its data stays.

## [0.2.0] – 2026-12-06

### Changed

- **A lean core.** Ovaro comes with what every team needs from the first day: Home, Inbox, My tasks, projects with
  List, Board, Calendar, Overview, Files, Note and Messages, status updates, rules, templates, team sync, the AI
  assistant, Ovi and import and export (backup, JSON, CSV). Everything else is an **installable plugin**: Timeline,
  Gantt and Workflow views, forms, pages, tables, goals, portfolios, reporting, workload, time tracking, the AI
  helpers, Asana sync, repositories and tickets, webhooks, the calendar export and the Trello import. Install them
  under **More › Plugins › Install** – they are listed there – or from the plugin portal. Data of a plugin you used
  stays in the workspace and shows again once it is installed.
- **GitHub Pages is the plugin portal** (<https://chris2011.github.io/ovaro/>): the plugins to install, each with
  its icon, picture, rights and an address to copy. Ovaro itself runs on your computer – desktop app, web build or
  Docker image of the release. A service worker of the app that ran there before removes itself.
- Every plugin has an icon – on the Plugins page, in the install dialog and in the portal.

### Added

- **A demo on the web** (<https://chris2011.github.io/ovaro/demo/>): Ovaro with a made-up team, its projects, goals
  and portfolio, and the plugins that show what it can do. Changes stay in that browser. Left out: the AI
  assistant and helpers, team sync, the remote API, the connections to Asana, GitHub and webhooks, and installing
  plugins – they need a server, a model, a key or your trust.

## [0.1.0] – 2026-12-06

The first version of Ovaro, built on the architecture of Tonwerk.

### Added

- **Workspaces** in the browser: several side by side, saved automatically, an empty one on the first start.
  Everything stays on this device.
- **Tasks** with assignee, start and due dates, recurrence, subtasks on as many levels as you set (Settings →
  Subtask levels, default 10; fewer levels move deeper subtasks up, never delete them), dependencies, tags, custom fields, a Markdown
  description with @mentions, attachments, likes, followers and an activity feed with comments; one task can live in
  several projects. Move one or many tasks to another project (task details, or select rows in the list), and drop a
  task onto another to make it a subtask. Completing a task shows a toast with **Restore**.
- **Tooltips** on every icon: hover or focus with the keyboard shows what it does or means.
- **Favourite star** next to every project in the sidebar and on the projects page: outlined, filled when it is a
  favourite.
- **Projects page** with filters (all, favourites, mine, team, active or archived) and a star per row; the project
  list in the sidebar gets a filter field from 8 projects on.
- **Repositories and tickets** _(Repositories and tickets 1.0.0)_: connect GitHub, GitLab, Bitbucket or Jira and
  import a repository as a project – its issues become tasks. Choose whether it keeps syncing both ways; conflicts are
  shown, nothing is overwritten. Open pull requests and discussions are listed in the project's Repository tab and
  stay where they are. Jira Cloud goes through the team's sync server: paste a team-sync invite code at the account.
  Assignees, milestones (as sections) and comments sync too. "Sync all" syncs every project whose sync is on.
  Instant updates: add the project's webhook address (on your sync server) to the repository, and changes come in at once.
- **Webhooks** _(Webhooks 1.0.0)_: Ovaro calls web addresses when a task is created, completed or changed, a comment
  is written, a status update posted … – signed if you like, kept on this device, never set up by the AI.
- **Write your own plugin**: a step-by-step guide and two example plugin packages (Pomodoro timer, Celebrations),
  each released on its own.
- **See before you install**: an installable plugin shows its name, version, author, source and the rights it asks
  for before anything of it runs; it installs only after your click and only if its code says the same.
- **Plugin portal**: every plugin with a picture and what it does, and an install link that opens Ovaro's Plugins page
  with the plugin's address filled in.
- **Ovaro on GitHub Pages and as desktop installers** with every release; the app works under a sub path.
- **Asana: sync all, and keep syncing or not**: "Sync all" brings every project of the Asana workspace – linked ones
  sync, the others are mirrored now. At the import choose whether a project keeps syncing; with the sync off it stays
  as imported (no automatic sync, no live push, deletions wait) and leaves the "Synced with Asana" group.
- **Synced projects in their own group** in the sidebar ("Synced with Asana", "Synced with GitHub").
- **Paste a list**: paste several lines into a task or subtask name and each line becomes its own task, in order
  (empty lines and list marks like "- " or "1." are left out; one undo step).
- **Complete subtasks too**: when you complete a task that still has open subtasks, the message offers "Also complete
  subtasks" – one click completes all of them (one undo step); "Restore" still brings the task back.
- **Sidebar sorting and search**: favorites and projects are sorted by name; the sort button next to Projects
  switches to newest first or the order they were added. The filter field now searches favorites too.
- **Team sync**: work in one workspace from several devices through your own sync server (`npm run sync-server`) –
  invite codes per person, live changes, offline queue; when two change the same thing, the first wins and the other
  is told.
- **Desktop app** for Windows, macOS and Linux (Tauri): `npm run desktop`, `npm run desktop:build`.
- **Faster, leaner undo**: each step keeps only what changed; Undo puts back just that, so notifications and other
  changes the app made in the meantime stay.
- **Install Ovaro as an app**: it has a manifest and icons, and opens without a network (a service worker keeps the
  app's code; your data stays in the browser as always).
- **Timesheet approvals**: hand in a week, the approver approves it or sends it back with a note; a week handed in is
  locked (Time tracking → Approvals).
- **Asana sync, nearly 1:1**: also the order of tasks, subtasks and sections, attachments (links and files), followers, your likes, comments deleted on one
  side, and fields or options made in Ovaro (when Asana's plan allows custom fields) – all merged with the last sync,
  so nothing is overwritten blindly.
- **Bundles**: fields, sections and rules several projects share (Workflow → Bundles, or a project's Customize).
  Change them in one project and update all from it; rules that name a section find the section of the same name.
- **Rules with “Otherwise”**: actions that run when the trigger happens but a check fails.
- **Proofing**: pin notes to spots of an image attachment; each note is a subtask, done when it is completed.
- **Undo only undoes what you did**: notifications, the first dashboard of a project and data moves of older versions
  are saved without an undo step of their own.
- **Customize shows rules and bundles** of the project; portfolio field values are part of the workspace now (undo,
  backup).
- **Asana sync** also brings and sends dependencies, the project's colour and description, and edited comments.
- **Project setup in one place**: “Customize” in the project header shows its fields (add from the library or new,
  reorder, remove) and which views show as tabs; “Share” sets who can see it, adds or removes members and copies a
  link. Next to “Add task” a menu adds a section or a milestone; “+” at the end of the List's header adds a field.
- **Soft motion**: pages, the task pane, the sidebar, rows and cards fade in gently; arrows of sections and subtasks
  turn instead of jumping; buttons and links ease their colours. Off when the system asks for less motion.
- **Ctrl+Enter no longer completes a task** by accident: it only sends what you write. Turn it on in Settings.
- **Section field as wide as its value** in the task details (every drop-down is now as wide as its choice).
- **Loading frame**: while Ovaro starts, a grey outline of the rail, sidebar and list shows at once; lists that load
  (Asana projects, model search) show grey rows. Shared pieces `OvSkeleton` and `OvSkeletonRows`.
- **Restore for 30 seconds**: the toast after completing a task stands out in both themes (light on dark, dark on
  light) and counts down the seconds left.
- **Section counts in front**: the number of tasks is a bubble before the section's (or column's) name; completed tasks
  the filter hides show as "✓ 3", so 0 means really empty. Deleting a section asks first.
- **Comment preview**: hovering a row's comment count shows the latest comment; a click opens the details.
- **Projects open in the List** (Settings → Projects open in: any view, or the first tab).
- **Safe Asana sync**: a three-way comparison with the last sync – one-sided changes go across, changes on both sides
  become conflicts you decide on the Asana sync page with both values side by side; nothing is overwritten or created
  twice. Deleted sections, tags and moves between parent tasks are synced too.
- **Planning with dates**: moving a task later in the Timeline or Gantt first shows which waiting tasks would move
  along and by how many days – move all, only this task, or cancel (command `task.shift`). **Dates from subtasks**
  sets a task's start and due date from its subtasks (command `task.rollupDates`); a subtask dated outside its
  parent is flagged. Timeline and Gantt get **Find task**, the Board **rows** by assignee or a single-select field,
  and the List **Expand / collapse subtasks** for all rows at once.
- **New logo**: the round check mark in blue and violet, in the rail, as the browser icon and in the README.
- **My tasks**, **Home** and **Projects** with sections, and the views **List**, **Board**, **Calendar**,
  **Timeline**, **Gantt**, **Overview**, **Files**, **Note**, **Messages** and **Workflow**.
- **Inbox**, **status updates**, **goals**, **portfolios**, **reporting**, **rules**, **forms**, **templates**,
  **pages**, **tables** and **workload** – each a plugin you can switch off.
- **Left rail**: choosing a hub opens its first entry, so the page always matches the sidebar.
- **Undo for everything** (Ctrl+Z), the command bar (Ctrl+K) with prefixes for commands, people, projects and pages,
  and Tab shortcuts for quick add, navigation and the open task.
- **Import and export:** Ovaro backup, JSON, CSV, Trello import and calendar export (.ics).
- **Ovi**, the guide in the corner: page help, a daily brief, tips – and he never takes over. He cheers and throws
  confetti when you complete a task.
- **Smooth long lists:** pickers measure their place only while open, and saving no longer walks the whole workspace
  on each change. Small animations for checking, menus and completed rows (off with reduced motion).
- **AI assistant** with your own local model, **AI helpers** for summaries, subtasks and status drafts, and the
  remote API (REST and MCP) for development.
- **Help** with tours, guides and a searchable FAQ; **simple and pro mode**; light and dark; English and German.
