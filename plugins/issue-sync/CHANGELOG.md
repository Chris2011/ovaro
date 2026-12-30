# Changelog – Repositories and tickets

The plugin `issue-sync`. Its version goes up only when the plugin itself changes: new features raise the minor
version, fixes and translations the patch version.

## [1.5.0] – Unreleased

### Added

- **Trello:** a board becomes a project, its lists the sections, its cards the tasks – with done, labels, the first
  member as assignee, start and due date and comments, both ways. Archived cards come in as done.
- **Redmine:** a project's tickets become tasks – with status (open or closed), assignee, versions as sections, start
  and due date, and notes as comments, both ways. Private notes stay there. The calls go through the Ovaro server.
- `#trello` and `#redmine` link their cards and tickets in a description or comment.

### Changed

- When a service says it got too many calls, the sync waits and goes on instead of failing.
- A ticket the service refuses no longer holds up the others; the error names the ticket and the reason.

### Fixed

- A change that could not be sent was taken back by the next sync. It stays now and goes out later.
- A conflict was settled by itself when another field of the same task went out.
- A task whose issue was deleted on the service came back there as a new issue.
- The tags of tasks from Bitbucket were removed by the sync (it has no labels).
- A project says that its sync is off or does not get through, and offers to switch it on (Ovaro 0.9.1). The sync
  starts as soon as Ovaro opens.
- A label written in capitals on one side only was sent back and forth.
- The page said "last sync never" until it was opened again.

## [1.4.0] – 2026-12-10

### Added

- **Link an issue while you write** (Ovaro 0.8.0 and later): in a description or comment type `#gh` (GitHub), `#gl`
  (GitLab), `#bb` (Bitbucket) or `#jira`. Your imported issues show grouped by project, the open project first; more
  words filter them. The link leads to the issue itself, so it works on the service too.

### Changed

- The page is called **GitHub, GitLab & co.** and is under **More** now, next to Asana sync – and works like it: every
  account lists its repositories at once, **Bring to Ovaro** becomes **Sync now** at the same place, only the button you
  click shows a spinner, and nothing moves meanwhile.
- An account connected again takes over its projects, so they go on syncing instead of coming in twice.

### Fixed

- The names of linked projects were cut off after a letter or two.

## [1.3.0] – 2026-12-09

### Added

- Tells Ovaro (0.7.0 and later) whether a project is connected with the repository or Jira right now; the project says so under its
  name, with a button to connect.

## [1.2.0] – 2026-12-07

### Changed

- Jira calls and instant updates go through the Ovaro server (Ovaro 0.4.0): no team invite code anymore. Jira
  accounts use the server's relay by themselves; **Instant updates** gives a webhook address on the Ovaro server at
  once.
- Says where tokens are kept now: with your account on the Ovaro server.

## [1.1.0] – 2026-12-06

### Changed

- An installable plugin now: it no longer comes with Ovaro. Install it from the plugin portal
  (<https://chris2011.github.io/ovaro/>) – copy its address and paste it under **More › Plugins › Install** – or from
  the list there. Your data of it stays in the workspace and shows again once it is installed.
- Has its own icon.
- Listed with the developer plugins.

## [1.0.0] – 2026-12-03 · Ovaro 0.1.0

### Added

- Connect GitHub (also Enterprise), GitLab (also self-hosted), Bitbucket and Jira accounts; the token stays on this
  device.
- Import a repository or Jira project as a project: its issues become tasks (name, description, done, labels as tags).
- Choose at the import, and any time later, whether both sides keep syncing or the project stays as imported.
- Two-way sync with a three-way merge: changes on one side carry over, changes on both sides become conflicts you
  settle – nothing is overwritten. New tasks in the project become issues; nothing is ever deleted on the other side.
- The project's Repository tab lists open pull requests (merge requests) and discussions with a link; they and the
  code stay where they are.
- Synced projects get their own group in the sidebar ("Synced with GitHub").
- Jira Cloud through the team's sync server: paste a team-sync invite code at the Jira account.
- "Sync all" syncs every linked project whose sync is on; one that fails does not stop the others.
- Instant updates: a webhook address on the team's sync server per project – changes there come in at once.
- Assignees sync as people (found by name, or a new profile), milestones (Jira: fix versions) as sections, and
  comments both ways.
