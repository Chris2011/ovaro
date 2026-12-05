---
title: Principles
sources: [docs/adr/001-core-vs-plugin.md, src/plugin-host/context.ts, src/commands/registry.ts, src/shared/ui/index.ts, src/workspace/schema.ts]
updated: 2026-12-01
---

# Principles

Principles serve one goal: code that is correct and easy to change. When two conflict, the order is correct, safe, simple, then elegant.

## KISS: keep it simple

- Take the simplest thing that fully works. Fully means edge cases and error handling too: simple is not incomplete.
- Prefer a plain function to a class, a class to a framework, the platform to a new dependency. The modal is the native `<dialog>` (`src/shared/ui/OvDialog.vue`); Markdown is a small own renderer (`src/shared/ui/markdown.ts`), not a library.
- Test it: can someone who has never seen this code follow it in one read?

## YAGNI: you aren't gonna need it

- No option, parameter or abstraction until a real caller needs it.
- A known limit gets a `shortcut:` comment naming the limit and when to lift it, e.g. the clone before each command in `src/workspace/workspaceStore.ts` ([ADR-004](../adr/004-workspace-document.md)).

## DRY: don't repeat yourself

- DRY is about knowledge, not text. Two pieces of code that must change together are a duplicate; two that only look alike are not.
- Example: label colours exist once as class maps in `src/shared/ui/colors.ts` (`bgOf`, `chipOf`); the hub list once in `src/shell/slots.ts` (`HUBS`).
- Wait for the third copy before extracting, unless the rule must never differ (validation of input from outside).
- A pattern used in three places becomes an `Ov*` component.

## SOLID, for TypeScript and Vue

Apply the idea, not the ceremony: a function or a type often does the job of an interface hierarchy.

| Principle             | Means here                                                  | In this repository                                                                                            |
| --------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Single responsibility | One reason to change. A component shows, a function decides | `src/task/quickAdd.ts` parses quick-add text; `src/task/QuickAddDialog.vue` only shows it                     |
| Open/closed           | Add behaviour by registering, not by editing the core       | Plugins call `ctx.ui.registerProjectView`, `ctx.commands.register`                                            |
| Liskov substitution   | An implementation keeps the promises of its contract        | Every `Plugin` can be activated, deactivated and fail without breaking the host                               |
| Interface segregation | Small, focused APIs                                         | `PluginContext` is grouped by area: `commands`, `ui`, `help`, `i18n`, `workspace`, `services`, `storage`      |
| Dependency inversion  | High-level code depends on a contract                       | Plugins import only `src/plugin-api.ts`; services are found by id ([ADR-003](../adr/003-service-registry.md)) |

Split by job, never by line count. A helper that only makes a function shorter hides the flow.

## Separation of concerns – always

Every file, function and component has one concern, and every concern has one home.

- The bootstrap only wires. Each feature sets itself up with its own `start…`/`register…` function: `startSettings` (`src/settings/startSettings.ts`), `startWorkspace` (`src/workspace/startWorkspace.ts`), `startFormats` (`src/formats/startFormats.ts`), `startPlugins` (`src/plugin-host/pluginManager.ts`). `src/app/startApp.ts` only calls them in order.
- Each feature registers its own commands (`registerTaskCommands`, `registerProjectCommands`, `registerShellCommands` …) and owns its repository.
- Cross-cutting helpers live with the concern they serve: the UI command runner with the error toast is in `src/commands/commandRunner.ts`.
- A component shows, a composable holds logic, a store holds state, a repository talks to storage, a query only reads (`src/workspace/queries.ts`).
- Signs of a mixed concern: a file imports from many features to do work (not just to wire), a function needs "and" to describe it, a change to one feature touches a file of another.

## Everything is a command

Anything a user can do goes through the command registry (`src/commands/registry.ts`) with an id and JSON parameters. The command bar, shortcuts, undo, the AI assistant and the remote API (REST + MCP) get it for free. UI code calls `run('task.update', …)` instead of writing the store. Details: [Workspace and commands](workspace.md).

## Errors are values

Commands never crash the app: `execute` returns `{ ok, error }`. Throw `AppError` with a code inside a command; the UI shows the translated text through `run`.

## Fail at the boundary

Check data where it enters: files, plugins, command parameters, storage. Inside, trust your own types. `migrateWorkspace` in `src/workspace/schema.ts` checks stored and imported workspaces once; `readFile` in `src/formats/formats.ts` checks what a format plugin returns.

## Checklist before finishing

- Does every line serve the task?
- Is there an existing helper, query or `Ov*` component that does this?
- Did the change reach every caller, test, text and translation it affects?
- What did you not check? Say so.
