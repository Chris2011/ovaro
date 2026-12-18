# Features

"(plugin)" marks the plugins you install when you need them – from the list under **More › Plugins › Available** or
from the [plugin portal](https://chris2011.github.io/ovaro/). Everything else comes with Ovaro. [Plugins](plugins.md)

![A project in the List view](../screenshots/hero.png)

## Work

- **[Home](../../src/plugins/builtin/home/README.md)** – a greeting, your week in numbers and widgets: My tasks,
  projects, goals, status updates, people and a notepad.
- **My tasks** – everything assigned to you, in Recently assigned, Do today, Do next week and Do later.
- **Projects** with sections and tasks. A task has an assignee, start and due date (with a time), recurrence,
  subtasks, dependencies, tags, custom fields, a Markdown description with @mentions, attachments (images, documents,
  videos … up to 1 GB), likes, followers
  and an activity feed with comments. A task can live in several projects at once; approvals and milestones are
  tasks too.
- **Task numbers and links** – every task has a number in its workspace (`#123`), given by the server and never
  reused. In a description or comment, `#` plus a number or a few words offers matching tasks and inserts a link to
  the one you pick; `@` stays for people. With GitHub, GitLab, Bitbucket, Jira, Redmine or Trello connected, `#gh`,
  `#gl`, `#bb`, `#jira`, `#redmine` and `#trello` do the same for their issues. The task pane shows the number and a **Mentioned in** list of the tasks
  that link to it. The command bar finds a task by its number (`#123`).
- **Deleting a task** asks first (you can turn that off) and can be taken back for 30 seconds; then it is gone for good.
- **[Inbox](../../src/plugins/builtin/inbox/README.md)** – notifications about assignments, comments, @mentions,
  approvals, status updates, messages and due dates.
- **[Portfolios](../../plugins/goals/README.md#portfolios)** (plugin, with goals) – projects (and portfolios) side by side with
  status, progress, owner and fields of their own.

![A task open in its pane](../screenshots/task.png)

### The views of a project

**Split view:** the columns button in a project's header opens a second project beside it. In the List, drag tasks
and sections from one project into the other.

| View                                                                | What it shows                                                   |
| ------------------------------------------------------------------- | --------------------------------------------------------------- |
| [List](../../src/plugins/builtin/view-list/README.md)               | sections and tasks; group, sort, filter, inline and bulk edit   |
| [Board](../../src/plugins/builtin/view-board/README.md)             | cards in columns – drag them; rows (swimlanes) by a field       |
| [Timeline](../../plugins/view-timeline/README.md#timeline) (plugin) | bars from start to due date; drag to plan                       |
| [Gantt](../../plugins/view-timeline/README.md#gantt) (plugin)       | dependencies, critical path, baselines, auto-shift              |
| [Calendar](../../src/plugins/builtin/view-calendar/README.md)       | the tasks of a month or week                                    |
| [Overview](../../src/plugins/builtin/view-overview/README.md)       | description, roles, key resources, milestones, status and goals |
| [Workflow](../../plugins/forms/README.md#workflow) (plugin)         | how work enters and moves: sources, sections, rules, forms      |
| [Dashboard](../../plugins/reporting/README.md) (plugin)             | charts over the project's tasks                                 |
| [Messages](../../src/plugins/builtin/messages/README.md)            | conversations that belong to no single task                     |
| [Files](../../src/plugins/builtin/view-files/README.md)             | every attachment of the project's tasks                         |
| [Note](../../src/plugins/builtin/view-note/README.md)               | one shared Markdown note                                        |

![Board](../screenshots/board.png)

![Gantt with dependencies and today's line](../screenshots/gantt.png)

## Workflow

- **[Rules](../../src/plugins/builtin/rules/README.md)** – when something happens to a task and the conditions hold,
  Ovaro acts: assign, move, set a field, comment, ask the AI … with a gallery of ready rules and a run log.
- **[Forms](../../plugins/forms/README.md)** (plugin) – intake forms with branching questions; every answer
  becomes a task.
- **[Templates](../../src/plugins/builtin/templates/README.md)** – project and task templates with dates relative to
  the start, a library of custom fields and bundles that several projects share.

## Strategy

- **[Goals](../../plugins/goals/README.md)** (plugin) – company, team and personal goals with metrics, sub-goals,
  a strategy map and status.
- **[Reporting](../../plugins/reporting/README.md)** (plugin) – dashboards with charts over tasks, projects, goals
  and time.
- **[Workload](../../plugins/workload/README.md)** (plugin) – who has how much to do, by day or week; drag work to
  balance it.
- **[Time tracking](../../plugins/time-tracking/README.md)** (plugin) – a timer and entries per task, timesheets
  with approval, budgets.
- **[Status updates](../../src/plugins/builtin/status-updates/README.md)** – how a project is doing, in colour and a
  few lines.

![Goals as a strategy map](../screenshots/goals.png)

## Knowledge

- **[Pages](../../plugins/pages/README.md)** (plugin) – a wiki of nested Markdown pages; checklist items become
  tasks.
- **[Tables](../../plugins/tables/README.md)** (plugin) – light databases with typed columns, filters and CSV
  export.

## People and more

- **Accounts and working together** – sign in with Google or your company's sign-in; your work is on your Ovaro
  server and opens on every device. **People › Invite** adds someone by e-mail address: once they sign in, they see
  the workspace. Changes show up live for everyone. Roles: admin (everything), member (works and invites, but changes
  no roles or addresses) and guest (reads only). [Server and accounts](server.md)
- **Teams and profiles** – everyone in the workspace with their tasks and projects.
- **[Plugins](plugins.md)** – almost everything in Ovaro is a plugin you can switch on and off.
- **Help** – a short tour the first time you open a page, how-to guides, a searchable
  **[FAQ](../../src/plugins/builtin/guide/README.md#faq)** and all [keyboard shortcuts](keyboard.md) (<kbd>?</kbd>).
- **Light and dark**, **English and German** ([languages](../../src/plugins/builtin/languages/README.md)).

![Dark mode](../screenshots/dark.png)

<p align="center"><img src="../screenshots/phone.png" alt="My tasks on a phone" width="300"></p>
