# Asana Feature Inventory (reference for Ovaro parity)

Status: research snapshot, 2026-12-01. Written in our own words for product planning. Do not copy Asana names, copy text, icons or visual design into Ovaro. Use this as a checklist of _capabilities_, then design Ovaro's own naming and UX.

Confidence legend:

- **[V]** verified on a public Asana page during this research (pricing, What's New, release posts, developer reference, feature pages).
- **[K]** from long-standing public documentation / well-known product behaviour; not re-verified line by line in late 2026. Check before relying on exact labels or limits.

Main sources: asana.com/pricing, asana.com/whats-new, Winter 2026 and Spring 2026 release posts (asana.com/inside-asana), asana.com/product/ai, asana.com/features/workflow-automation/rules, developers.asana.com (API reference index, Task and CustomField schemas), help.asana.com (rules, CSV import, keyboard shortcuts), forum.asana.com.

---

## 1. Data model

### 1.1 Containers and hierarchy [V/K]

| Object                       | Purpose                                                                                                                        | Key attributes / behaviour                                                                                                                                                                                                                                                                                                           |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Workspace / Organization** | Top-level tenant. An _organization_ is a workspace bound to a company email domain; a plain _workspace_ has no domain binding. | name, email domains, members, guests (external emails), admins/super admins. Users can belong to several.                                                                                                                                                                                                                            |
| **Team**                     | Group of members inside an organization; owns projects, portfolios, goals, messages, calendar.                                 | name, description, visibility (public to org / request to join / private), team members + team admins, permissions for who may add members/create projects.                                                                                                                                                                          |
| **Project**                  | Main work container. Lives in one team.                                                                                        | name, owner, start/due date, color + icon, status (latest status update), privacy (public to team / private to members, plus "comment-only" members), default view, custom field settings, sections, members with roles (Admin, Editor, Commenter, Viewer), project brief/Overview, template origin, archived flag.                  |
| **Section**                  | Ordered grouping of tasks within a project. In Board view a section = a column.                                                | name, order. Tasks belong to exactly one section per project. Sections can also exist in My tasks.                                                                                                                                                                                                                                   |
| **Task**                     | Unit of work.                                                                                                                  | See 1.2.                                                                                                                                                                                                                                                                                                                             |
| **Subtask**                  | A task whose parent is another task; can be nested multiple levels.                                                            | Same fields as task; not automatically in the parent's project unless multi-homed; can have own assignee/dates/subtasks.                                                                                                                                                                                                             |
| **Portfolio**                | Collection of projects (and nested portfolios) for monitoring.                                                                 | name, owner, color, members, custom fields (portfolio-level), items list, status updates, dashboard, workload, timeline.                                                                                                                                                                                                             |
| **Goal**                     | Objective (OKR-style).                                                                                                         | name, owner, time period (FY/H/Q), team or company scope, metric (number/percent/currency, start, target, current), progress source, status (on track / at risk / off track / achieved / partial / missed / dropped), parent goal, sub-goals, supporting work (projects/portfolios/tasks), custom fields (enhanced in 2026), weight. |
| **Tag**                      | Workspace-wide label across projects.                                                                                          | name, color, followers; tasks can have many tags; a tag has its own task list view.                                                                                                                                                                                                                                                  |
| **Table / Record**           | Newer database-style object (API resources _Tables_, _Records_); appears as "tables" on pricing.                               | Treat as structured rows outside the task model.                                                                                                                                                                                                                                                                                     |
| **Pages** (Q3 2026)          | Document-style pages for planning and collaboration.                                                                           | New in 2026; details sparse.                                                                                                                                                                                                                                                                                                         |

API resource catalogue (developer reference index, 2026) [V]: Tasks, Task templates, Projects, Project templates, Project briefs, Sections, Portfolios, Goals, Goal relationships, Status updates, Stories, Attachments, Reactions, Notifications, Access requests, Memberships, Custom fields, Custom field settings, Custom types, Tables, Records, Tags, Rules, Events, Webhooks, Time tracking entries, Time tracking categories, Time periods, Timesheet approval statuses, Allocations, Rates, OOO entries, Users, Teams, Team/Workspace memberships, Roles, User task lists, Typeahead, Agents, AI Studio usage, Audit log, Exports, Organization exports, Jobs, Batch API. Plus app components: Lookups, Modal forms, Rule actions, Widgets.

### 1.2 Task fields [V for API fields, K for UI]

- `gid`, `name`, `resource_subtype`: `default_task` | `milestone` | `approval` | `custom` (custom task types) [V]
- `completed`, `completed_at`, `completed_by` [V]
- `approval_status`: `pending` | `approved` | `changes_requested` | `rejected`; kept in sync with `completed` (pending = incomplete, others = complete) [V]
- `assignee` (single user), `assigned_by`, `assignee_section` (section in assignee's My tasks); `assignee_status` (`inbox|later|new|today|upcoming`) is deprecated [V]
- `start_on` / `start_at`, `due_on` / `due_at` (date or datetime); milestones cannot have a start date [V]
- `notes` / `html_notes` (rich description), `created_at`, `modified_at`, `created_by` [V/K]
- `parent`, `num_subtasks`, `memberships[]` (project + section pairs = multi-homing), `projects[]`, `tags[]`, `followers[]` (collaborators), `likes[]` / `num_likes`, `hearts` (legacy) [K]
- `dependencies[]` / `dependents[]` (blocked by / blocking) [K]
- `custom_fields[]` (values), `external` (integration data), `permalink_url`, `actual_time_minutes` (time tracking) [K]
- Recurrence: daily / weekly (weekdays) / monthly (day or nth weekday) / yearly / periodically (N days after completion) [K]

### 1.3 Special task types [K]

- **Milestone**: diamond icon, zero-duration checkpoint, shown on Timeline/Gantt; "mark as milestone" toggle.
- **Approval**: completion replaced by Approve / Request changes / Reject buttons; outcome stored in approval_status.
- **Custom task types** (Advanced+/Enterprise, pricing [V]): admin-defined types (e.g. "Bug", "Request") with their own icon, default fields and statuses.

### 1.4 Dependencies [K]

- "Blocked by" / "Blocking" links between tasks, cross-project allowed.
- Blocked tasks show a warning icon; assignee is notified when blocker completes ("task unblocked" rule trigger [V]).
- Timeline/Gantt: drawn as arrows; option to auto-shift dependent dates when a predecessor moves (preserve buffer / consume buffer / ignore).
- Limit ~30 dependencies+dependents per task (historical limit).

### 1.5 Custom fields [V]

Types (`resource_subtype`): `text`, `number`, `enum` (single-select), `multi_enum` (multi-select), `date` (date or date+time), `people`, `reference` (link to tasks/projects/portfolios/goals/teams/records), plus representation types `custom_id` (auto ID with prefix, e.g. "BUG-123") and `formula` [V]. Also exists: **timer / time tracking** field (estimated vs. actual time) [K].

Properties [V/K]:

- Enum options: name, color, enabled (disabled options are kept on old tasks).
- Number: `precision` (decimals), `format` (`none`, `currency` with `currency_code`, `percentage`, `custom` with `custom_label` and position prefix/suffix), currency symbol display.
- `is_formula_field`, `is_lookup_field` (lookup pulls values from referenced objects), `id_prefix` (custom ID), `display_value` (string rendering).
- Scope: _library_ (org-wide, reusable, can be locked to admins / creator) vs _local_ (single project). Field settings on a project control "is important" (shows in list column and task pane).
- Formulas: arithmetic on number fields, counts of subtasks, date differences; shown in project/portfolio fields and dashboards.
- 2026: higher field limit per project; custom fields on goals with sort/filter/categorize [V].

### 1.6 Collaboration objects [V/K]

- **Stories**: activity feed entries on tasks/projects/goals. Two kinds: _comments_ (user text, rich text, @mentions, attachments, pin to top, edit, delete) and _system stories_ ("X changed due date", "X added to project"). Stories support reactions (`Reactions` resource) and likes.
- **Likes / reactions**: thumbs up (like) on tasks and comments; emoji reactions on comments and status updates.
- **Followers (collaborators)**: users who receive notifications on a task; assignee and creator auto-follow; @mentioned users are added. Join/leave via "F".
- **Attachments**: file upload (from computer, Google Drive, Dropbox, Box, OneDrive/SharePoint), external link attachments, inline image previews, version uploads; proofing annotations on images/PDF/video (Advanced+). Personal plan limit 100 MB per file [V].
- **Status updates**: on projects, portfolios, goals. Fields: status color (On track / At risk / Off track / On hold / Complete), title, summary, highlights/sections (what we've done, what's next, blockers), embedded charts/tasks, author, date.
- **Messages**: conversation threads posted to a project or team, with recipients, comments, reactions.
- **Project brief / Overview**: rich-text description, key resources, roles list, milestones, connected goals, latest status.

### 1.7 Multi-homing [K]

A single task can belong to multiple projects at the same time (each with its own section placement). Changes are reflected everywhere; project-specific custom fields are added per project. Shown as project chips in the task pane; shortcut Tab+P adds a project. Subtasks can also be multi-homed.

### 1.8 Templates [V/K]

- **Task templates**: per-project reusable task presets (name, description, assignee, fields, subtasks, relative due dates, dependencies). Pick from "Add task" dropdown.
- **Project templates**: saved project structures (sections, tasks, subtasks, fields, rules, forms, roles, dates relative to project start or end). Gallery: Asana-provided, organization/team-published ("custom templates"). Template management dashboard (Enterprise) [V]. Templates can include placeholder roles that are filled at creation.
- **Goal templates and types** (newer) [V].

### 1.9 Forms [V/K]

Attached to a project; each submission becomes a task (optionally in a chosen section, with assignee). Question types: single-line text, paragraph, single-select (dropdown), multi-select (checkbox), date, number, attachment, name/email (auto for logged-in users). Questions can map to custom fields. Branching logic (show question X based on answer Y) is Advanced+ [V]. Branding (cover image, color), confirmation message, public vs org-only access, form submission rule trigger.

### 1.10 Rules and Bundles [V/K]

- **Rule**: trigger(s) + optional conditions + action(s), scoped to project/portfolio (and with 2026 automation builder, tasks/projects/portfolios). Up to ~20 actions per rule [V]. Pausable without deletion, duplicatable within/across projects (2026) [V], activity log per project/portfolio [V].
- **Bundle**: reusable package of rules, sections, fields, task templates and project-level settings applied to many projects; editing the bundle updates all projects using it (Enterprise / Advanced, verify) [V for existence].

---

## 2. Navigation & UI

### 2.1 Sidebar [K, redesigned Q3 2026 V]

Top block: **Home**, **My tasks**, **Inbox**. Then **Insights** group: Reporting (dashboards), Portfolios, Goals, (Workload in some plans). **Starred** (user-pinned projects/portfolios/dashboards/tags, reorderable). **Projects** (recent). **Teams** (team list with expandable projects). Bottom: Invite teammates, Help, Upgrade/Trial banner. Sidebar can be collapsed (Tab+O). Customization: reorder, hide items, notification badges.

2026: "Modes" navigation (organize by type of work: day-to-day vs strategic) and a redesigned navigation shipped Q3 2026 [V]. Treat sidebar labels as fluid.

### 2.2 Top bar [K]

- Global **Create** button (+): Task, Project, Message, Portfolio, Goal, Invite; plus Dashboard / Pages in newer builds.
- **Search** box with typeahead (tasks, projects, people, tags, portfolios, goals) and **Advanced search** (filters: in projects, assigned to, due date, completion, custom fields, tags, collaborators, attachments, created/modified/completed by/on, subtasks yes/no). Saved searches can be added to sidebar/favorites.
- AI entry point (Asana AI / chat / Dash), help (?), profile avatar menu (profile, settings, admin console, workspace switcher, log out), trial/upgrade button.

### 2.3 Task detail pane [K]

Opens on the right (or full screen / Tab+X). Layout top to bottom:

1. Toolbar: Mark complete (or Approve controls), like, attach, subtasks, copy link, full screen, "…" menu (duplicate, convert to milestone/approval/project, make recurring, print, delete, add to another project), close.
2. Task name (editable).
3. Field grid: **Assignee**, **Due date** (with optional start date, time, recurrence), **Projects** (each with section dropdown), **Dependencies**, then project **custom fields** (each as a row), **Tags**.
4. **Description** (rich text: bold, italic, underline, strike, lists, checklist, code, links, @mentions of people/tasks/projects, headings, embeds).
5. **Subtasks** list (inline add, drag to reorder, assignee/date per subtask).
6. Activity feed: comments and system history (toggle "All activity" vs "Comments").
7. Comment composer, then **Collaborators** row (follower avatars + add) and Join/Leave task.

### 2.4 Project header and tabs [K/V]

Header: project name, color/icon, favorite star, status pill (sets status), Share button (members/permissions), Customize (fields, rules, apps, forms), member avatars. View tabs (each can be added, renamed, reordered, set default): **Overview**, **List**, **Board**, **Timeline**, **Gantt**, **Calendar**, **Workflow** (visual builder), **Dashboard**, **Messages**, **Files**, **Note** (free rich-text doc tab), plus embedded external tabs and saved custom views. Toolbar per view: Add task, Filter, Sort, Group, Options/Hide, Search, view settings.

### 2.5 My tasks [K]

Personal list of all tasks assigned to the user across projects. Default sections: **Recently assigned**, **Do today**, **Do next week**, **Do later** (user can rename/add sections). Auto-promote rules: move tasks to sections by due date (e.g. due within N days to "Do today"). Views: List, Board, Calendar, Files, Dashboard. Shortcuts Tab+Y (today), Tab+U (upcoming / next week), Tab+L (later) — legacy labels [V third-party]. Own rules supported (personal automation). Private tasks with no project live only here.

### 2.6 Home [K]

Greeting with date, quick stats (tasks completed, collaborators), and customizable widgets: My tasks (Upcoming/Overdue/Completed tabs), Projects (recent + create), People (frequent collaborators), Goals, Portfolios, Status updates, Notepad (private note), Assigned tasks (tasks I've assigned others), Learning / Forms, AI/Dash insights panel. Background/color customization and widget size options.

---

## 3. Views

### 3.1 List [K]

- Spreadsheet-like rows; columns: Task name, Assignee, Due date, then custom fields, Projects, Tags, Created/Modified/Completed on/by, Likes, Dependencies, Time tracking.
- Columns show/hide, resize, reorder via drag; per-view saved column set.
- **Group by**: sections (default), assignee, due date, custom field, project (in multi-project views), none. **Sort**: due date, start date, assignee, created/modified/completed, likes, alphabetical, custom field values, priority. **Filter**: incomplete/complete/all (with "completed since" windows), due this week/next week, assigned to me, quick filters, multiple custom field filters, tags; AND/OR advanced filters; saved as view.
- Inline editing of every cell; Enter adds next task; paste multiline creates multiple tasks; drag rows between sections; expand subtasks inline; multi-select (Ctrl/Cmd+click, Shift+click) for bulk edit (assignee, dates, fields, move, delete, complete).
- Section headers collapsible; "Add section".

### 3.2 Board [K]

- Kanban: columns = sections (or grouped by a custom field / assignee in newer builds). Cards show name, assignee avatar, due date, chosen fields, cover image (from first image attachment), subtask count, likes, comment count.
- Drag cards between columns (updates section/field) and reorder; drag columns. Add card at top/bottom; collapse columns; WIP-style card count per column. Rules commonly trigger on "moved to section".

### 3.3 Timeline and Gantt [K/V]

- **Timeline**: horizontal bars from start to due date; drag bar to move, drag edges to resize; milestones as diamonds; dependency arrows drawn by dragging between bars; zoom levels Days/Weeks/Months/Quarters/Half-years/Years; group by section/assignee/field; unscheduled tasks drawer; color bars by field; today line; conflicts flagged (dependency violated in red).
- **Gantt** (separate tab): table + bars, hierarchical subtasks, dependencies, **critical path** highlight [V], **baselines** (snapshot planned dates to compare against actuals), date-shift behaviour for dependents, export as PDF/PNG.
- Project-level and portfolio-level timelines (portfolio timeline shows each project's span + milestones).

### 3.4 Calendar [K]

Month and week grid; tasks shown on due date (or spanning start–due); drag to reschedule; unscheduled panel; color by field; filter; weekends toggle; add task by clicking a day. iCal subscription for external calendars (see §7).

### 3.5 Workload [V/K]

Capacity chart per person across portfolio projects or universal (whole org): stacked effort per day/week, effort measured by task count, number field (e.g. points/hours) or time estimate; capacity line per person (custom capacity, OOO entries [V API]); drag tasks to rebalance; over-capacity highlighted red. 2025–2026 additions: **allocations** (assign % or hours of a person to a project) [V API], **placeholder profiles** (unnamed roles), **capacity planning**, **universal resource management** [V pricing].

### 3.6 Dashboards / Reporting [V/K]

- Project dashboards: auto charts (tasks by section, incomplete by assignee, upcoming by assignee, by completion status over time) + custom charts.
- **Universal reporting** dashboards: charts across projects/portfolios/teams/goals. Chart types: bar, column, line, burnup, burndown, donut, lollipop, number (KPI) tile, stacked variants. Data sources: tasks, projects, portfolios, goals, time. Configure: x-axis (grouping), measure (count, sum/avg of number field, time), filters, colors. Chart template library and chart customization [V]. Text and embedded widgets. Export PDF/PowerPoint [V pricing]. Click a bar to drill into task list.

---

## 4. Collaboration and planning features

### 4.1 Inbox and notifications [K]

Tabs: **Activity** (default), **Bookmarks**, **Archive**, plus custom tabs (by sender, project, type). Notifications for: assigned to you, @mention, comment on followed task, due date change, task completed, status update, approval requested, message posted, project invites, goal updates. Actions per item: archive (I), mark read/unread, bookmark, unfollow (F), reply inline, react. Filters (unread, @mentioned, assigned to me, by person). Keyboard J/K to move. Email digest settings, push/desktop settings, "Do not disturb" schedule.

### 4.2 Status updates [K/V]

On projects, portfolios, goals. Template sections: summary, what's been accomplished, next steps, blockers, plus auto-inserted charts, milestone lists, child-project statuses. Status colors. AI can draft them from activity ("smart status") [K]. Reminders to owners on a cadence (weekly etc.). Readers can react and comment. Portfolio summary PDF (Enterprise) [V].

### 4.3 Messages [K]

Team- or project-scoped threads; recipients (team, project members, individuals); rich text, attachments, reactions, comments; appear in Inbox; can be converted into tasks.

### 4.4 Goals [V/K]

- Company, team and individual goals [V]; hierarchy (parent/sub-goals); goal strategy map visualization [V].
- Progress sources: manual, from sub-goals (rollup average or **weighted goals** [V]), from projects/portfolios (task completion %), from a number custom field or **external integration** (e.g. Salesforce, Tableau sheets) — "automatic goal progress" [V].
- Time periods (FY, H1/H2, Q1–Q4), owners, members, status updates, check-in reminders.
- Saved grid views, goal reporting dashboards, templates and types, custom fields on goals with sort/filter [V].

### 4.5 Portfolios [V/K]

List of projects (and nested portfolios) with columns: status, progress (% complete), owner, start/due dates, priority, latest status update, custom portfolio fields, task counts. Views: List, Timeline, Workload, Dashboard, Messages, Progress. Bulk status reminders, rollup status, portfolio dashboards [V], shared project access via portfolio permissions (2026) [V].

### 4.6 Time tracking and resourcing [V]

- Per-task time tracking: estimated time + actual time (manual entries or start/stop timer); time entries have date, duration, user, category (time tracking categories [V API]), billable flag.
- **Timesheets** (weekly grid of entries, submission/approval statuses [V API]), **user rates**, **project budgets** with cost/revenue rollups — sold as a paid add-on on Starter/Advanced/Enterprise; 14-day self-serve trial (Spring 2026) [V].

### 4.7 Approvals [K]

Task type with Approve / Request changes / Reject. Approver = assignee. Approval rules: "when moved to section X, create approval for Y". Approval outcome posts to activity and can trigger rules.

### 4.8 Proofing [K]

On image, PDF and video attachments: click to drop numbered annotation pins; each pin creates a subtask assigned to someone, with a comment thread; resolve pins by completing subtasks. Advanced+ [V pricing lists proofing].

---

## 5. Automation

### 5.1 Rules [V/K]

Triggers (verified categories plus known options):

- Task added to project / moved to section / created in project.
- Task completed / marked incomplete; approval status changed.
- Field changed: assignee set/changed, due date set/changed/removed, custom field value changed (to specific value).
- Date-based: due date approaching (N days), task overdue, start date arrives.
- Task unblocked (dependency completed).
- Form submitted (optionally specific form/answer).
- Comment added; tag added; subtask added (newer).
- External triggers from integrations (Slack message, Jira status, email, etc.).
- Multiple triggers per rule; conditions ("check if" field = X, assignee is, etc.) with if/else branching (rule builder enhancements 2026) [V].

Actions:

- Set assignee (fixed, task creator, round-robin — round robin shipped Q3 2026 [V]).
- Move to section / add to another project / remove from project.
- Set/clear custom field, set due date (relative), mark complete/incomplete, set approval.
- Add collaborators, add comment, add subtasks, create task from task template, duplicate task, add tag.
- Request approval, send reminders.
- External: send Slack/Teams message, send email (Gmail/Outlook), create Outlook/Google Calendar event, create Jira issue, Zendesk, HubSpot, etc. [V list].
- AI actions ("AI-powered rules"): classify, summarize, extract fields, draft response, with automatic model selection (2026) [V].
- Script actions (run custom JS in a sandbox, Enterprise) [V pricing].
- Limits: up to 20 actions per rule [V]. Starter has a monthly action cap; Advanced+ "unlimited rules" [V].

### 5.2 Workflow builder [V/K]

Visual project tab ("Workflow") that lays out the intake → sections → automations pipeline: ways tasks enter (forms, task templates, other projects), each section with its rules, and "when tasks move here" automation cards. Lets non-technical users build rules per stage.

### 5.3 Automation builder (Q3 2026) [V]

Unified builder for automations across tasks, projects and portfolios in one place.

### 5.4 Forms — see §1.9. Branching forms Advanced+ [V].

### 5.5 Bundles [V/K]

"Workflow bundles": group rules, sections, fields, task templates and settings, apply to many projects, centrally updated.

### 5.6 Smart workflows / AI Studio [V]

No-code builder for AI-powered workflows: intake (incl. Slack intake, Winter 2026), classify, route, assign roles when a task becomes a project, send alerts. Metered by AI Studio credits (see §10).

---

## 6. AI [V unless noted]

| Capability                           | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **AI Teammates**                     | Agents that take tasks inside workflows. Prebuilt gallery (30+ for marketing, ops, IT; examples: campaign brief writer, workflow optimizer, compliance checker), industry packs (manufacturing, retail, prof. services, healthcare), or no-code custom ones. Can be assigned tasks, @mentioned, connect to Slack, Canva, HubSpot, MS Teams, OneDrive, Gmail, Google Calendar, Outlook. Personalized recommendations of which teammate to use. |
| **Asana Dash** (Q3 2026)             | Personal AI "chief of staff": prioritizes your day, surfaces next steps from meetings, Slack, email; routes work to AI Teammates.                                                                                                                                                                                                                                                                                                             |
| **AI Studio**                        | No-code builder for AI automations (intake, classification, routing, alerts); uses credit pool. Separate from AI Teammates quota.                                                                                                                                                                                                                                                                                                             |
| **AI Meetings**                      | Converts meeting action items into tasks assigned to people or AI Teammates; links discussions to the work graph.                                                                                                                                                                                                                                                                                                                             |
| **AI Assists** [V pricing; detail K] | In-product helpers: smart summaries (task/comment thread summary), smart status (draft status update from project data), smart fields (suggest fields/options), smart chat (ask questions about your work; Tab+J), writing help (improve/shorten text), smart goals (draft goals), smart project creation (generate project from a brief), AI-suggested subtasks.                                                                             |
| **AI Connectors / MCP**              | Use Asana from Claude, ChatGPT, Gemini, Copilot: create projects, assign work, check status, flag risks.                                                                                                                                                                                                                                                                                                                                      |
| **Work Graph** (Q3 2026)             | Shared context map of people, agents, tasks, projects, goals, dependencies.                                                                                                                                                                                                                                                                                                                                                                   |
| **Governance**                       | AI uses user's existing permissions, human-in-the-loop checkpoints, admin AI controls, no partner model training.                                                                                                                                                                                                                                                                                                                             |

---

## 7. Import / export / integrations

### 7.1 CSV import [V/K]

- Entry: new project > Import spreadsheet, or project "…" > Import > CSV.
- Upload CSV; Asana auto-maps columns by header name; user can remap each column or "Ignore". Mappable targets: Task name, Description, Assignee (email), Collaborators, Due date, Start date, Section/column, Subtask of (parent task name via "Parent task" column; parents must appear above children), Dependencies ("blocked by" names; commas in names break it), Tags, Projects, custom field (creates new field or maps to existing; detects type), Completed.
- Dates in US month/day/year. Preview step ("Make changes") before import.
- Other importers: Trello, Smartsheet, Excel/Sheets copy-paste (paste multiline creates tasks), Monday/Jira via partners (Unito sync [V]).

### 7.2 Export [V/K]

- Project: CSV export (task rows with all fields, section column, projects, parent), JSON export (full project via "…" > Export), print (list or board), PDF/PNG for Timeline/Gantt, dashboards PDF/PowerPoint [V].
- My tasks / search results: CSV.
- Organization export (admin, JSON, whole org; Enterprise add-on) [V].
- **iCal sync**: subscription URL for a project calendar or My tasks to Google Calendar / Outlook / Apple Calendar.

### 7.3 Integrations [V/K]

100+ free integrations [V]. Notable: Slack, Microsoft Teams, Outlook, Gmail, Google Workspace (Drive, Calendar, Sheets), Zoom, Dropbox, Box, OneDrive/SharePoint, Notion, Confluence, Jira Cloud (two-way sync, Advanced+), GitHub, GitLab, Figma, Canva, Adobe Creative Cloud, HubSpot, Salesforce, Zendesk, PagerDuty, Tableau, Power BI, Zapier, Make, Unito, Loom, Miro, Typeform, Google Forms, Claude/ChatGPT/Gemini/Copilot connectors. Developer platform: REST API, webhooks, OAuth apps, App Components (widgets, rule actions, modal forms, lookups), Audit Log API.

---

## 8. Keyboard shortcuts [V via help/forum/third-party; verify in-app with Ctrl/Cmd+/]

Asana uses **Tab as a modifier** (press and hold Tab, then letter). Cmd on macOS = Ctrl on Windows.

**Global / navigation**

| Keys                 | Action                         |
| -------------------- | ------------------------------ |
| Ctrl/Cmd + /         | Show shortcut list             |
| Tab + Q              | Quick add task                 |
| Tab + Z              | Go to My tasks                 |
| Tab + I              | Go to Inbox                    |
| Tab + H              | Go to Home                     |
| Tab + /              | Search                         |
| Tab + O              | Collapse/expand sidebar        |
| Tab + X              | Full screen / focus mode       |
| Tab + J              | AI chat (when AI enabled)      |
| Esc                  | Close detail pane              |
| Ctrl/Cmd + N / T     | New window / tab (desktop app) |
| Ctrl/Cmd + Shift + + | New task (desktop app)         |

**Task actions (selected task)**

| Keys                   | Action                                         |
| ---------------------- | ---------------------------------------------- |
| Enter                  | New task below                                 |
| Ctrl/Cmd + Enter       | Complete task                                  |
| Tab + Delete           | Delete task                                    |
| Tab + A                | Assign                                         |
| Tab + M                | Assign to me                                   |
| Tab + D                | Set due date                                   |
| Tab + F                | Add collaborator                               |
| Tab + T                | Add tag                                        |
| Tab + P                | Add to project                                 |
| Tab + S                | Focus subtasks                                 |
| Tab + C                | Comment                                        |
| Tab + Enter            | Post comment (from comment box)                |
| Tab + N                | New section                                    |
| Shift + Tab + M        | Add milestone                                  |
| Tab + Y / U / L        | My tasks: Do today / Upcoming / Later (legacy) |
| F                      | Follow/unfollow task                           |
| Ctrl/Cmd + ↑/↓         | Move task up/down                              |
| Ctrl/Cmd + Shift + ↑/↓ | Jump to next/previous section                  |
| Ctrl/Cmd + C / V       | Copy tasks / paste lines as tasks              |
| Ctrl/Cmd + K           | Insert hyperlink (in text)                     |
| Tab + B                | Read aloud (easter egg)                        |

**Selection**: ↑/↓ move, Shift+↑/↓ range, Ctrl/Cmd+click multi-select, Shift+click range.

**Inbox**: J/K next/previous, H inbox tab, S archive tab, I archive, U move back to inbox, F follow/unfollow.

**Rich text**: Ctrl/Cmd+B/I/U, Ctrl/Cmd+Shift+7/8 lists, `@` mention, `:` emoji, Markdown-like `*`/`-` auto-lists [K].

---

## 9. What's new / premium features 2025–2026

**2025 (K, from prior releases; verify dates)**

- **AI Studio GA** — no-code AI workflow builder with credit-based pricing.
- **AI Teammates beta** — first agents that take assigned tasks.
- **Smart workflow gallery** — prebuilt AI automation recipes.
- **Universal reporting & chart template library** — cross-object dashboards.
- **Capacity planning / placeholders / allocations** — forward-looking resourcing.
- **Timesheets, rates, budgets** — time-to-money tracking add-on.
- **Custom task types** — admin-defined task types.
- **Critical path & baselines in Gantt**.
- **Goal strategy map, weighted goals, goal types/templates**.
- **Script actions** in rules (Enterprise).
- **Sandboxes, multi-org deployment, service accounts** (Enterprise admin).

**Winter 2026 [V]**

- AI Teammates prebuilt set (brief writer, workflow optimizer, compliance specialist) + custom builder.
- Asana app inside Claude (status, preview, create projects).
- Slack intake via AI Studio.
- Custom fields on goals (sort/filter/categorize by progress).
- Expanded custom field limits per project.
- Shared project access through portfolios.
- Modes navigation (announced as coming soon).
- Rule builder enhancements for conditional logic; rule duplication.
- Automatic AI model selection for AI-powered rules.

**Spring 2026 (May 20) [V]**

- AI Teammates gallery + no-code custom teammates living in workflows.
- AI Studio expansion (auto role assignment, rule-logic routing).
- AI connectors for Claude, ChatGPT, Gemini.
- Unito two-way sync.
- Timesheets & Budgets add-on with AI planning recommendations; self-serve 14-day trial.

**June 2026 platform launch + Q3 2026 [V]**

- "Agentic work management" positioning; 30+ prebuilt + industry AI Teammates.
- Personalized AI Teammate recommendations.
- Asana Dash (AI chief of staff).
- Vertical automation builder (tasks/projects/portfolios).
- AI Teammate integrations (Slack, Canva, HubSpot, Teams, OneDrive, Gmail, GCal, Outlook).
- Round-robin assignment.
- Cross-app access (secure cross-app workflows).
- Pages (doc-style collaboration).
- Redesigned navigation.
- Asana Work Graph.
- Announced new apps: Service Management (IT), "Command" for builders (API shows Teamspaces, Tickets, Releases, Coding Agent Sessions), Client Management (pro services).

---

## 10. Feature-by-tier matrix

Prices [V]: Personal $0 (max 2 users per current pricing page); Starter $10.99/user/mo annual ($13.49 monthly); Advanced $24.99 annual ($30.49 monthly); Enterprise and Enterprise+ custom.

AI quotas [V]: AI Teammates + Dash 5 requests/user/month, capped at 50 per account (Starter, Advanced) or 250 (Enterprise, Enterprise+); AI Studio credits per billing account per month: 50K Starter, 75K Advanced, 200K Enterprise/Enterprise+; extra requests $0.50 prepaid / $0.60 pay-as-you-go.

Legend: Y = included, — = not included, A = add-on. Tier placement of individual rows is **[K]** (pricing page text did not expose checkmarks); confirm on asana.com/pricing.

| Feature                                               | Personal    | Starter         | Advanced      | Enterprise | Enterprise+ |
| ----------------------------------------------------- | ----------- | --------------- | ------------- | ---------- | ----------- |
| Unlimited tasks, projects, comments, messages         | Y           | Y               | Y             | Y          | Y           |
| File storage                                          | 100 MB/file | unlimited       | unlimited     | unlimited  | unlimited   |
| List, Board, Calendar, My tasks, Overview, Note       | Y           | Y               | Y             | Y          | Y           |
| Recurring tasks, multi-homing, bulk actions           | Y           | Y               | Y             | Y          | Y           |
| Basic forms                                           | Y           | Y               | Y             | Y          | Y           |
| Timeline, Gantt                                       | —           | Y               | Y             | Y          | Y           |
| Start dates/times, dependencies, milestones           | —           | Y               | Y             | Y          | Y           |
| Custom fields, project dashboards                     | —           | Y               | Y             | Y          | Y           |
| Workflow builder, custom templates                    | —           | Y               | Y             | Y          | Y           |
| Rules                                                 | —           | Y (monthly cap) | Y (unlimited) | Y          | Y           |
| Asana AI (assists, teammates, Studio credits)         | —           | Y               | Y             | Y          | Y           |
| Admin console, private projects/teams, guests         | —           | Y               | Y             | Y          | Y           |
| Goals (company/team/individual)                       | —           | limited         | Y             | Y          | Y           |
| Portfolios, portfolio dashboards                      | —           | —               | Y             | Y          | Y           |
| Workload / capacity                                   | —           | —               | Y             | Y          | Y           |
| Approvals, proofing                                   | —           | —               | Y             | Y          | Y           |
| Forms with branching                                  | —           | —               | Y             | Y          | Y           |
| Time tracking                                         | —           | —               | Y             | Y          | Y           |
| Timesheets, rates, budgets                            | —           | A               | A             | A          | A           |
| Jira Cloud two-way sync                               | —           | —               | Y             | Y          | Y           |
| Reference fields, formulas, universal reporting       | —           | —               | Y             | Y          | Y           |
| Critical path, baselines                              | —           | —               | Y             | Y          | Y           |
| Custom task types, bundles                            | —           | —               | Y             | Y          | Y           |
| Salesforce/Tableau/Power BI integrations              | —           | —               | Y             | Y          | Y           |
| SAML SSO, SCIM, custom branding                       | —           | —               | —             | Y          | Y           |
| Template & custom-field management dashboards         | —           | —               | —             | Y          | Y           |
| Universal resource management, placeholders           | —           | —               | —             | Y          | Y           |
| Script actions, sandboxes, service accounts           | —           | —               | —             | Y          | Y           |
| Audit Log API, data residency (add-on)                | —           | —               | —             | Y          | Y           |
| HIPAA, Enterprise Key Management, SIEM/DLP/eDiscovery | —           | —               | —             | A          | Y           |
| 24/7 support, 99.9% SLA                               | —           | —               | —             | Y          | Y           |

Security & admin items listed on pricing [V]: SOC 2 Type II, MFA, 256-bit encryption, cross-regional backups, Google/Microsoft SSO, SAML, read-only link management, admin console, comment-only projects, license pausing, app management, locking custom fields, admin announcements, guest invite permissions, automatic guest removal, view-only licensing, multi-org deployment, permissions add-on (trusted-domain guests, mobile controls, disable attachments, custom RBAC).

---

## 11. Parity notes for Ovaro (suggested MVP ordering)

1. Core model: org > team > project > section > task (+subtasks, multi-homing, followers, stories, attachments, tags).
2. Views: List, Board, Calendar, My tasks, Inbox; task pane; search.
3. Custom fields (text, number, single/multi select, date, people), templates, forms.
4. Timeline/Gantt with dependencies; milestones; approvals.
5. Rules engine (trigger/condition/action) with section/field/date triggers.
6. Dashboards; portfolios; goals with rollup.
7. Workload, time tracking, import/export (CSV/JSON/iCal), public API + webhooks.
8. AI layer (summaries, status drafts, agent assignees) last.

Unverified in this pass: exact current sidebar labels after the Q3 2026 navigation redesign, exact tier placement per row, full rule trigger/action option list, and complete current shortcut list (help center article content did not load).
