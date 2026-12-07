---
title: Vue reactivity
sources: [.claude/skills/vue-best-practices/references/reactivity.md, .claude/skills/vue-pinia-best-practices/SKILL.md, src/settings/settingsStore.ts, src/workspace/workspaceStore.ts, src/workspace/startWorkspace.ts, src/plugin-host/pluginStorage.ts]
updated: 2026-12-07
---

# Vue reactivity

## Choosing the primitive

- Primitives (string, number, boolean): `shallowRef` (`src/settings/settingsStore.ts`).
- Arrays and objects that are replaced as a whole: `shallowRef` (`src/plugin-host/usePluginList.ts`); registries of slots: `shallowReactive` arrays (`src/shell/slots.ts`).
- The workspace document, edited in place by commands: `ref`, deeply reactive (`src/workspace/workspaceStore.ts`). Views see a task change at once without extra events.
- Derive with `computed`; use `watch` only for side effects (saving settings, theme on `<html>`).

## Pinia

- Setup stores (`defineStore('id', () => { … })`) return every piece of state, so devtools see it.
- Stores hold UI state. The command registry, undo history and plugin host live in their features outside Vue; stores only mirror what the UI needs (`canUndo`, `undoLabel` in the workspace store).
- Settings persist through `bindSettings` (`src/settings/settingsStore.ts`): add a key to `PERSISTED` and it is loaded and saved.

## The workspace and undo

- The workspace is plain JSON. Undo clones `toRaw(store.ws)` with `JSON.parse(JSON.stringify(…))` before and after each undoable command (`src/workspace/workspaceStore.ts`); undo and redo replace `store.ws` as a whole.
- So never hold a task object across an `await` or an undo: keep its id and look it up again (`ws.tasks[id]`). A `computed` that reads `store.ws.tasks[id]` stays right.
- Never put class instances, functions, `Date`s, Maps, Sets or DOM nodes into the document: they break cloning, saving and export.
- Plugins read the document as `DeepReadonly<Workspace>` (`ctx.workspace.get()`); casting the readonly away to write is a bug – write through commands.
- Big derived data (groups, search) belongs in a `computed` over a query from `src/workspace/queries.ts`; never deep-watch the workspace – a deep watch walks the whole document on every change (a rename cost ~100 ms in a large workspace). Sending to the server listens to `history.committed` instead (`src/workspace/startWorkspace.ts`).
- Per-row work in long lists is multiplied by the rows: count things once in the list (a `computed` map) and pass the number as a prop, instead of each row scanning `ws.stories` or `ws.tasks`.

## Values that go to the server

Everything stored goes to the backend as JSON. Strip Vue proxies first with a JSON round trip, as `startWorkspace` does for the patches of each step (`src/workspace/startWorkspace.ts`), `bindSettings` for settings (`src/settings/settingsStore.ts`) and `createPluginStorage` for plugin data (`src/plugin-host/pluginStorage.ts`).
