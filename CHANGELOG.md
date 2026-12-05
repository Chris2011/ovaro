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

| Version                   | Date       | In one sentence                                                                               |
| ------------------------- | ---------- | --------------------------------------------------------------------------------------------- |
| [0.1.0](#010--2026-12-06) | 2026-12-06 | Tasks, projects and their views, goals, automation, pages and a local AI – all in the browser |

Plugin versions per app version (**bold** = new version, plain = unchanged, – = not there yet):

| Plugin                                                                                         | 0.1.0     |
| ---------------------------------------------------------------------------------------------- | --------- |
| [AI assistant](src/plugins/builtin/ai-assistant/CHANGELOG.md) (`ai-assistant`)                 | **1.1.0** |
| [AI helpers](src/plugins/builtin/ai-assists/CHANGELOG.md) (`ai-assists`)                       | **1.0.0** |
| [Example plugin](src/plugins/builtin/example/CHANGELOG.md) (`example`, dev builds only)        | **1.0.0** |
| [FAQ](src/plugins/builtin/faq/CHANGELOG.md) (`faq`)                                            | **1.0.0** |
| [CSV import & export](src/plugins/builtin/format-csv/CHANGELOG.md) (`format-csv`)              | **1.0.0** |
| [Calendar export (.ics)](src/plugins/builtin/format-ical/CHANGELOG.md) (`format-ical`)         | **1.0.0** |
| [JSON import & export](src/plugins/builtin/format-json/CHANGELOG.md) (`format-json`)           | **1.0.0** |
| [Backup (.ovaro)](src/plugins/builtin/format-ovaro/CHANGELOG.md) (`format-ovaro`)              | **1.0.0** |
| [Trello import](src/plugins/builtin/format-trello/CHANGELOG.md) (`format-trello`)              | **1.0.0** |
| [Forms](src/plugins/builtin/forms/CHANGELOG.md) (`forms`)                                      | **1.0.0** |
| [Goals](src/plugins/builtin/goals/CHANGELOG.md) (`goals`)                                      | **1.0.0** |
| [Ovi](src/plugins/builtin/guide/CHANGELOG.md) (`guide`)                                        | **1.0.0** |
| [Home](src/plugins/builtin/home/CHANGELOG.md) (`home`)                                         | **1.0.0** |
| [Inbox](src/plugins/builtin/inbox/CHANGELOG.md) (`inbox`)                                      | **1.0.0** |
| [Languages](src/plugins/builtin/languages/CHANGELOG.md) (`languages`)                          | **1.0.2** |
| [Messages](src/plugins/builtin/messages/CHANGELOG.md) (`messages`)                             | **1.0.0** |
| [Pages](src/plugins/builtin/pages/CHANGELOG.md) (`pages`)                                      | **1.0.0** |
| [Portfolios](src/plugins/builtin/portfolios/CHANGELOG.md) (`portfolios`)                       | **1.0.0** |
| [Remote control](src/plugins/builtin/remote-api/CHANGELOG.md) (`remote-api`, development only) | **1.1.0** |
| [Reporting](src/plugins/builtin/reporting/CHANGELOG.md) (`reporting`)                          | **1.0.0** |
| [Rules](src/plugins/builtin/rules/CHANGELOG.md) (`rules`)                                      | **1.0.0** |
| [Status updates](src/plugins/builtin/status-updates/CHANGELOG.md) (`status-updates`)           | **1.0.0** |
| [Tables](src/plugins/builtin/tables/CHANGELOG.md) (`tables`)                                   | **1.0.0** |
| [Templates](src/plugins/builtin/templates/CHANGELOG.md) (`templates`)                          | **1.0.0** |
| [Board view](src/plugins/builtin/view-board/CHANGELOG.md) (`view-board`)                       | **1.0.0** |
| [Calendar view](src/plugins/builtin/view-calendar/CHANGELOG.md) (`view-calendar`)              | **1.0.0** |
| [Files](src/plugins/builtin/view-files/CHANGELOG.md) (`view-files`)                            | **1.0.0** |
| [Gantt view](src/plugins/builtin/view-gantt/CHANGELOG.md) (`view-gantt`)                       | **1.0.0** |
| [List view](src/plugins/builtin/view-list/CHANGELOG.md) (`view-list`)                          | **1.0.0** |
| [Project note](src/plugins/builtin/view-note/CHANGELOG.md) (`view-note`)                       | **1.0.0** |
| [Project overview](src/plugins/builtin/view-overview/CHANGELOG.md) (`view-overview`)           | **1.0.0** |
| [Timeline view](src/plugins/builtin/view-timeline/CHANGELOG.md) (`view-timeline`)              | **1.0.0** |
| [Workflow view](src/plugins/builtin/view-workflow/CHANGELOG.md) (`view-workflow`)              | **1.0.0** |
| [Workload](src/plugins/builtin/workload/CHANGELOG.md) (`workload`)                             | **1.0.0** |
| [Time tracking](src/plugins/builtin/time-tracking/CHANGELOG.md) (`time-tracking`)              | **1.0.0** |
| [Asana sync](src/plugins/builtin/asana-sync/CHANGELOG.md) (`asana-sync`)                       | **1.0.0** |
| [Team sync](src/plugins/builtin/team-sync/CHANGELOG.md) (`team-sync`)                          | **1.0.0** |
| [Repositories and tickets](src/plugins/builtin/issue-sync/CHANGELOG.md) (`issue-sync`)         | **1.0.0** |
| [Webhooks](src/plugins/builtin/webhooks/CHANGELOG.md) (`webhooks`)                             | **1.0.0** |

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
