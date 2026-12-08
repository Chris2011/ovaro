# Import and export

**More › Import & export** – everything in one place.

![Import and export](../screenshots/data.png)

| Format                                                                         | Import                                                          | Export                         |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------- | ------------------------------ |
| [Ovaro backup](../../src/plugins/builtin/import-export/README.md#backup-ovaro) | a backup opens as a new workspace, or is compared with this one | the whole workspace (`.ovaro`) |
| [JSON](../../src/plugins/builtin/import-export/README.md#json)                 | task lists of other work-management tools as a new project      | a project                      |
| [CSV](../../src/plugins/builtin/import-export/README.md#csv)                   | spreadsheets, with a column mapping                             | a project as a spreadsheet     |
| [Trello](../../plugins/more-formats/README.md#trello-import) (plugin)          | a board export as a project                                     | –                              |
| [Asana backup](../../plugins/asana-sync/README.md) (plugin)                    | every project of the backup as a new project                    | in the plugin (all projects)   |
| [Calendar](../../plugins/more-formats/README.md#calendar-export-ics) (plugin)  | –                                                               | tasks with a due date (`.ics`) |

A project can also be exported on its own (its **…** menu) and brought into another workspace: new things come in,
and a comparison shows what differs. Other tools: see [Connectors](connectors.md).

A backup (`.ovaro`) is still the way to take a workspace elsewhere – to another Ovaro server, or to keep a copy of
your own. The full backup of a server is a database backup ([Server and accounts](server.md#backups)).

## Data from before 0.4.0

Up to 0.3.0 Ovaro kept everything in the browser. When this browser still holds such workspaces, Ovaro says so after
you sign in: **Upload to the server** brings each of them to the server as a new workspace of your account. Nothing
is overwritten. The copy in the browser stays until you click **Delete the copy in this browser** – a second,
separate click. The command bar has **Upload to the server** too.
