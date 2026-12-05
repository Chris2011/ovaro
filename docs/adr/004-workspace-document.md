# ADR-004: One JSON document per workspace, snapshot undo

- **Status:** accepted; decision 3 (snapshot undo) replaced by [ADR-006](006-patch-undo.md)
- **Date:** 2026-12-01

## Context

Ovaro keeps a whole team's work: people, teams, projects, sections, tasks with subtasks and dependencies, custom
fields, tags, comments and activity, status updates, goals, portfolios, messages, rules, forms, templates, pages,
notifications, attachments, time entries, tables and dashboards. Every change must be undoable (`Mod+Z`), the AI's
changes too, and the whole thing must load fast, save without a button, export and import, and work offline.

Options looked at:

| Option                                                     | Undo                                 | Save / export                                     | Effort                         |
| ---------------------------------------------------------- | ------------------------------------ | ------------------------------------------------- | ------------------------------ |
| **One JSON document per workspace, snapshot undo**         | clone before/after each command      | one row per workspace, the document is the backup | small                          |
| One IndexedDB table per entity, undo by inverse operations | every command writes its own inverse | many tables, export collects them                 | large, easy to get wrong       |
| CRDT document (Yjs, Automerge)                             | built in                             | binary format, own tooling                        | large; worth it only with sync |

## Decision

1. A workspace is **one plain JSON document** (`Workspace` in `src/workspace/types.ts`, schema version 1): entities in
   records keyed by id, order in id arrays on the parent (`Project.sectionIds`, `Section.taskIds`,
   `Task.subtaskIds`), a task in several projects through `Task.memberships`. No classes, no functions, dates as
   strings.
2. The document lives in a Pinia store as a deep `ref` (`src/workspace/workspaceStore.ts`); views read it directly
   or through `src/workspace/queries.ts`.
3. **Every change is an undoable command.** The registry runs it in `History.transact` (`src/commands/history.ts`),
   which clones the document before and after (`JSON.parse(JSON.stringify(toRaw(ws)))` – a JSON clone, because a
   reactive proxy inside the document would make `structuredClone` throw). No change, no step; nested commands are
   one step; a failing command rolls back. 100 steps are kept.
4. Plugins write their part only through `ctx.services.get('workspace').mutate(fn)`, which throws
   `workspace.outsideCommand` unless a transaction runs (`src/workspace/workspaceService.ts`). After each change the
   workspace commands emit domain events (`src/workspace/events.ts`) for rules, inbox and plugins.
5. **Autosave:** 400 ms after the last change (at the latest after 3 s) the document is written to the `workspaces`
   table of IndexedDB (`src/workspace/startWorkspace.ts`, `src/workspace/workspaceRepo.ts`). Loading runs
   `migrateWorkspace` (`src/workspace/schema.ts`), which checks the document and lifts old schema versions.
6. **Several workspaces per device:** a list in the same table, a switcher, "New workspace" empty or with demo data
   (`src/workspace/seed.ts`). Opening another workspace saves the current one and clears the undo history. An
   imported backup becomes a new workspace; existing ones are never overwritten.
7. Attachment bytes are not part of the document: they live in the `files` table, the document keeps metadata.

## Limits and the upgrade path

- A snapshot clones the whole document twice per command and compares the JSON. That is fast up to about 10 000
  tasks (a few MB); above that, typing in a task name gets noticeably slower and the 100 undo steps use a lot of
  memory. The code marks it with a `shortcut:` comment in `src/workspace/workspaceStore.ts`.
- **Upgrade path (P13):** keep the command boundary and swap the inside of `History`: record patches while a command
  runs (Immer-style `produceWithPatches`, or a proxy that logs path/old/new) and store the patches and their inverses
  instead of clones. Commands, plugins and the `mutate` rule stay as they are, because nobody but `History` sees how a
  step is stored. The same patches are the unit of sync (ADR-005).
- Autosave writes the whole document. With large workspaces it moves to writing only changed records, once patches
  exist.

## Consequences

- Undo, redo, export, import, backup and demo data are each a few lines: the document is the format.
- The AI assistant's changes of one answer run inside one command and are one undo step.
- Everything that belongs to the work must be in the document, never in plugin storage – or it is not undoable and
  not exported.
- No direct references between objects: everything links by id, and a deleted entity must be removed from every id
  array that names it (the delete commands do this).
