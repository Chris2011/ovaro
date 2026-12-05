---
title: Workspace and commands
sources: [docs/adr/004-workspace-document.md, src/workspace/types.ts, src/workspace/schema.ts, src/workspace/workspaceStore.ts, src/workspace/startWorkspace.ts, src/workspace/workspaceService.ts, src/workspace/events.ts, src/workspace/commandKit.ts, src/commands/history.ts, src/commands/registry.ts]
updated: 2026-12-01
---

# Workspace and commands

## The document

- One workspace is **one plain JSON document** (`Workspace` in `src/workspace/types.ts`, schema 1): records keyed by id (`users`, `projects`, `sections`, `tasks`, `customFields`, `tags`, `stories`, `goals`, `portfolios`, `rules`, `pages` …). Order lives in id arrays on the parent (`Project.sectionIds`, `Section.taskIds`, `Task.subtaskIds`); a task in several projects has several `memberships`.
- No class instances, functions, `Date` objects or DOM nodes in it: it is cloned for undo, saved to IndexedDB and exported as JSON. Dates are `YYYY-MM-DD` strings, moments ISO strings.
- New ids come from `newId()` (`src/workspace/schema.ts`, also in `@/plugin-api`). Colours are `Color` names, never hex.
- A new field or record needs a default in `createWorkspace` and, if old documents lack it, a step in `migrateWorkspace`, which checks every stored and imported workspace once.
- Attachment bytes live in the `files` table (`src/shared/storage/db.ts`), the document keeps only their metadata.
- My tasks is a project of kind `my-tasks` per user (`myTasksProject` in `src/workspace/queries.ts`).

## Reading

- Core code reads `useWorkspaceStore().ws`; plugins read `ctx.workspace.get()` (read-only, reactive).
- Shared read logic goes into `src/workspace/queries.ts` (`projectTasks`, `groupTasks`, `sortTasks`, `matchesFilter`, `searchWorkspace` …), exported to plugins as `queries` from `@/plugin-api`. Do not copy a query into a view.

## Changing: only through commands

- Every change is a command with `undoable: true`. The registry runs it inside `History.transact` (`src/commands/history.ts`): a clone before, a clone after, one undo step; nothing changed → no step; nested commands merge into the outer one; a throw rolls back.
- The clone is `JSON.parse(JSON.stringify(…))` of `toRaw(store.ws)` (`src/workspace/workspaceStore.ts`), not `structuredClone`: a reactive proxy that slipped into the document would make `structuredClone` throw.
- Undo keeps patches – each changed path with its value before and after – and writes them into the reactive document ([ADR-006](../adr/006-patch-undo.md)); one clone before each command remains, fine up to about 50 000 tasks.
- Plugins with data of their own (goals, rules …) change it inside their own undoable command through `ctx.services.get('workspace').mutate(ws => …)`. `mutate` throws `workspace.outsideCommand` when no transaction runs (`src/workspace/workspaceService.ts`). Never write `ctx.workspace.get()`.
- Use the helpers in `src/workspace/commandKit.ts`: `need(ws, 'tasks', id)` (throws `tasks.notFound`), `nonEmpty`, `insertAt`/`without` for id arrays, `logActivity` for the task's activity feed, `touch` for `modifiedAt`.

## Writing a command

```ts
ctx.commands.register({
  id: 'goals.create',          // area.verb, starts with the plugin id
  title: 'goals.create',       // i18n key: command bar, undo label
  category: 'goals',
  undoable: true,              // changes the workspace
  palette: false,              // false when it needs parameters
  description: 'Creates a goal and returns its id.',   // English, one sentence: AI tools + remote API
  params: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
  run: (p: { name: string }) => ctx.services.get('workspace').mutate((ws) => { … }),
});
```

- Every command a program could call gets `description` and `params` (JSON Schema). The AI assistant and the remote API (REST, MCP) build their tools from them; a vague description makes small local models fail.
- `readOnly: true` for commands that only read (the AI runs them without asking); `remote: false` for commands that need what JSON cannot carry (a `File`) or only make sense in the UI (focus, open dialogs).
- Validate parameters at the top of `run` and throw `AppError` with a code (`src/workspace/taskCommands.ts`). Return the new id from create commands.
- Keybindings: `Mod+K`, `Shift+?`, or a Tab chord `Tab+Q` (Tab held as a modifier, `src/commands/keybindings.ts`). Plain keys and Tab chords do nothing while typing in a field. Check for clashes with `grep -rn "keybinding" src` first.
- UI code runs commands through `useServices().run(id, params)`, which shows the error toast.

## Domain events

- Workspace commands emit `DomainEvent`s (`task.created`, `task.completed`, `task.assigned`, `comment.added` …, `src/workspace/events.ts`) after the change. Rules, the inbox and plugins listen with `ctx.workspace.on(listener)` instead of watching the store.
- A listener that changes the workspace runs a command; it must not loop on its own event.

## Workspaces and saving

- `startWorkspace` opens the last workspace (or an empty one on the first start; demo data only in tests, `test/fixtures/demoWorkspace.ts`) and autosaves 400 ms after a change (`watchDebounced`, max wait 3 s) through `src/workspace/workspaceRepo.ts`.
- Several workspaces per device: `workspace.create`, `workspace.open`, `workspace.delete`. Opening another one clears the undo history.
- Imports never overwrite: a backup becomes a new workspace, a fragment is merged with `workspace.importFragment` (see [Plugins](plugins-and-commands.md#file-formats)).
