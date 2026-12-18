# Plugins

Almost everything in Ovaro is a plugin: the views, Home, the inbox, the AI, Ovi … **More › Plugins** has two tabs:
**Installed** switches them on and off, one by one; **Available** lists the ones you can add. Each has its icon.

Ovaro comes with what every team needs from the first day: Home, Inbox, the List, Board, Calendar, Overview, Files,
Note and Messages of a project, status updates, rules, templates, the AI assistant, help and Ovi, and
import and export. The rest you install when you need it – what belongs together is one plugin: **Timeline and
Gantt**, **Forms and workflow**, **Goals and portfolios**, **Time tracking** (with a Pomodoro timer), **More formats**
(calendar export, Trello import), pages, tables, reporting, workload, the AI helpers and the connectors (Asana,
repositories and tickets, Miro boards, webhooks). A plugin you remove keeps its data in the workspace; it shows again once the
plugin is back.

![The Plugins page](../screenshots/plugins.png)

## The plugin portal

The plugins to install are on the **[plugin portal](https://chris2011.github.io/ovaro/)**, each with its icon, a
picture, what it does and the rights it asks for. **Copy address** copies where Ovaro installs it from; paste it under
**More › Plugins › Available**. The portal and the [demo](https://chris2011.github.io/ovaro/demo/) are the only parts
of Ovaro on the web – Ovaro itself runs on your own
[server](server.md).

## Install more

**More › Plugins › Available** lists the plugins that come with this copy of Ovaro and takes the address of a plugin
folder (from the portal, or of a single `.js` module) or a `.js` file. Before anything is installed, Ovaro shows what the plugin says about itself – name,
version, author, where it comes from and the rights it asks for – and installs it only after you click **Install**.
Plugins run with the app's rights – install only what you trust. Installed plugins can be removed again; their data
stays.

## Write one

Your own page, project tab, task-pane block, command or reaction to what happens in the workspace: the guide
**[Writing a plugin](../../plugins/README.md)** shows it step by step, with two example packages.
