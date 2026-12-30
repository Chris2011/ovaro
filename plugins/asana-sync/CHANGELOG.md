# Changelog

## [1.4.0] – Unreleased

### Changed

- **A restored backup stays connected with Asana:** its projects keep their links, as at the time of the backup, so
  the next sync brings only what changed in Asana since then – nothing comes over twice. A project already connected
  here comes in as a copy with its sync off. Needs Ovaro 0.9.1.

### Added

- **Merge a conflict** instead of picking a side: text (name, description) is merged line by line – lines both sides
  changed stay in both versions for you to edit –, lists (tags, followers, dependencies) take what each side added or
  removed, and a single value (section, assignee, start or due date) takes the side that has one; when both have one,
  you choose it. The merged value goes to both sides.
- **Keep in Ovaro** next to **Sync to Asana** in a conflict: both sides stay as they are and nothing is sent. What you
  keep is listed under "Kept in Ovaro only", where you can still sync it either way. If Asana changes it again, Ovaro
  asks you again.
- **Ignore** a conflict you do not care about: both sides stay as they are and Ovaro never asks about it again, even if
  Asana changes it. Ignored ones are in a closed list on the Asana page, where you can still sync them.
- **Only the differences:** each side of a conflict lists just what changed since the last sync – new, removed or
  moved, with the place in an order and how many entries there are now –, by name, not by id.
- Changes and conflicts are marked as in git – **+ added**, **− deleted**, **~ changed** – and name their project.
- The Asana page says how many Asana projects there are and how many of them are connected here; without a connection
  it says how many projects here wait to sync again.

### Fixed

- The Asana page shows the projects of the workspace you switched to, not those of the one before.
- **A project says "connected" only when it really syncs.** Until now a token and a link were enough: projects from a
  restored backup said so although their sync was never switched on. Now they say "Disconnected from Asana" with
  **Turn sync on** next to it, and a sync that does not get through says so and why, with the time of the last one.
- A project whose sync was never switched on sent changes to Asana but got none back. Now nothing goes in or out by
  itself while the sync is off; what changed meanwhile goes out once it is on, or with **Sync now**.
- The sync starts as soon as Ovaro opens instead of after three minutes, and at once when you switch it on.
- **Sync all** with "Keep syncing afterwards" switches the sync on for projects from a restored backup too. The page
  counts for how many projects it is on.
- The buttons of a conflict say what they do: **Sync to Asana** and **Sync to Ovaro**.
- The subtasks of a task deleted here and changed in Asana wait with it for your decision; the next sync no longer
  deletes them in Asana.
- **Deleting a connected project here no longer deletes its tasks in Asana.** The delete dialog asks: with "Also
  delete it in Asana" the project goes in Asana too (30 seconds later, as long as you can bring it back here);
  without, Asana keeps everything and only the connection ends. Needs Ovaro 0.9.1.
- A restored backup also gets Asana's favourites (when connected); favourites come in Asana's order, Ovaro's own ones
  stay where they are.

## [1.3.2] – 2026-12-10

### Changed

- Attached files of Ovaro 0.9.0 (in its file storage) go to Asana as files, up to Asana's limit of 100 MB.

## [1.3.1] – 2026-12-10

### Changed

- A deleted task is deleted in Asana only after the 30 seconds in which you can bring it back (Ovaro 0.8.0 and later).

### Fixed

- Nothing moves any more when you click **Sync now** or **Bring to Ovaro**: messages float over the page, conflicts
  found meanwhile are offered there, and a project brought over no longer opens by itself.

## [1.3.0] – 2026-12-09

### Added

- Tells Ovaro (0.7.0 and later) whether a project is connected with Asana right now; the project says so under its
  name, with a button to connect.

### Changed

- The connection is shown as a card: who is connected, the workspace and the options, each with its explanation.

### Fixed

- **Sync now** shows a spinner on that project only and leaves the other buttons usable: more projects can be started
  and run one after the other. The list no longer disappears for a moment after a sync.

## [1.2.0] – 2026-12-08

### Added

- **Open a backup again.** A backup ("Download all projects") opens under **More › Import & export** – with any
  of the import buttons or as JSON: every project in it comes in as a new project, with its sections, tasks, subtasks,
  comments, fields, tags and people. The projects are copies; they say they came from Asana but do not sync.

## [1.1.1] – 2026-12-07

### Changed

- Says where the token is kept now: with your account on the Ovaro server.

## [1.1.0] – 2026-12-06

### Changed

- An installable plugin now: it no longer comes with Ovaro. Install it from the plugin portal
  (<https://chris2011.github.io/ovaro/>) – copy its address and paste it under **More › Plugins › Install** – or from
  the list there. Your data of it stays in the workspace and shows again once it is installed.
- Has its own icon.

## [1.0.0] – 2026-12-01 · Ovaro 0.1.0

### Added

- Order of subtasks and attachments (Asana's as links here; a file here is uploaded, a link stays a link); order
  conflicts name the tasks and sections.
- Order of tasks and sections, followers, likes (mine), deleted comments, and new fields and options from Ovaro are
  synced too; a field Asana refuses (free plan) stays in Ovaro and is not asked for again.
- Dependencies, the project's colour and description, and comments edited on one side are synced too (merged like
  everything else).
- Safe sync: every value is compared with what both sides had at the last sync. A value changed only in Asana comes
  here, one changed only here goes there, and one changed on both sides becomes a **conflict**: nothing is overwritten,
  the Asana sync page shows both values with when each changed, and you pick the side that stays. A sync first sends
  deletions, then brings Asana's changes, then sends Ovaro's; before a task is changed in Asana it is read again.
- Deleting a task here deletes it in Asana only when nobody changed it there since the last sync; a task deleted in
  Asana but changed here is kept until you decide. A deleted section is deleted in Asana once its tasks moved out; a
  section deleted in Asana goes here when it is empty. Tags (new ones too) and moves to another parent task are sent.
- One sync job at a time, and each new task or section is linked (and saved) the moment Asana made it – nothing is
  created twice. Each sync lists what it brought in and sent (old → new).
- "Sync all" (`asana-sync.syncAll`): every project of the chosen workspace in one go – linked ones sync, the others
  are mirrored. Projects whose sync is off are left out.
- "Keep syncing after the import": choose at the mirror (and with Sync all) whether a project keeps syncing. Off, it
  stays as imported – no automatic sync, no live push, its deletions wait – and it leaves the "Synced with Asana"
  group. The per-project switch is now called "Sync on".
- Connect with Asana through a personal access token; bring projects over with sections, tasks, all levels of
  subtasks, comments, tags, custom fields and people; sync both ways, on demand or automatically;
  create Ovaro projects in Asana.
- Field values from an Asana CSV export: custom fields (also premium ones, which the API hides on free plans) go into
  the mirrored tasks, matched by Task ID – or by task name into a copy of the project, only chosen columns. Columns
  with the same name fill one field; new fields go to the field library. Later syncs keep them.
- Favourites: projects starred in Asana become favourites here – on each pull, and for projects mirrored before with
  “Take favourites” (`asana-sync.importFavorites`). Only adds stars, never removes Ovaro's own.
- Live push: every change here to a linked project – completing, editing, moving, deleting a task, a comment, a
  renamed project or section – goes to Asana about a second later (“Send changes at once”, on by default). A deleted
  task is deleted in Asana with its subtasks; deleting a whole project or section here leaves Asana's as they are.
