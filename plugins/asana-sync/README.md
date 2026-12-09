# Asana sync

![Asana sync](../../docs/screenshots/asana-sync.png)

More → Asana sync. Paste a personal access token from Asana, choose the workspace, then “Bring to Ovaro” for a project.
Afterwards “Sync now” (or Automatic) sends what changed in Ovaro to Asana and brings changes from Asana here. Ovaro
projects can be created in Asana too. The token is kept with your account on the Ovaro server, never in the workspace.

A project says under its name whether it is connected with Asana. “Not connected” → **Connect** leads here: paste the
token again; the projects keep their links, so nothing comes in twice.

Nothing is overwritten blindly: each value is compared with what both sides had at the last sync. Changed on one
side only, that side wins; changed on both sides, the page shows a conflict with both values and you pick one.
Deleting here deletes in Asana only when the task was not changed there since.

**Download all projects (backup)** saves every project of the Asana workspace as one JSON file. It opens again
under **More › Import & export** (any import button, or JSON): each project comes in as a new project with its
sections, tasks, subtasks, comments, fields, tags and people – a copy that shows it came from Asana but does not sync.
