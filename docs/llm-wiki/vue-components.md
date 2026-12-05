---
title: Vue components
sources: [.claude/skills/vue-best-practices/SKILL.md, https://vuejs.org/style-guide/, src/shell/TopBar.vue, src/plugin-host/PluginCard.vue, src/settings/ModeSwitch.vue]
updated: 2026-12-01
---

# Vue components

Vue 3.5, `<script setup lang="ts">`, Composition API only. General rules: skill `vue-best-practices`. This page adds what is specific here.

## Structure

- Section order: `<script setup>`, then `<template>`, then `<style>` (rarely needed: use classes).
- One job per component. A page only composes parts and reads like a table of contents (`src/settings/SettingsView.vue`).
- A list item with its own actions is its own component (`src/plugin-host/PluginCard.vue`, `src/plugins/builtin/view-list/ListRow.vue`).
- Stateful logic goes into a composable next to its concern (`src/plugin-host/usePluginList.ts`, `src/projects/useViewConfig.ts`); pure calculation into a plain `.ts` file of the feature (`src/task/quickAdd.ts`) or a query (`src/workspace/queries.ts`).
- No logic in templates beyond one simple expression. Name it with a `computed`.
- Use the `Ov*` library (see [UI and styling](ui-and-styling.md)) instead of repeating daisyUI class strings.

## Props and events

- Type with `defineProps<{ … }>()` and `defineEmits<{ … }>()`. Destructure props with defaults (Vue 3.5 reactive destructure), as in `src/shared/ui/OvButton.vue`.
- Props down, events up. Never change a prop – least of all a task or project from the workspace.
- Pass what the component shows, not a whole object it could dig through. Exception: views get `project` or `task` and read the rest through queries.
- Two-way contracts use `defineModel` (`src/shared/ui/OvPopover.vue`, `src/shared/ui/OvDialog.vue`).
- A control that changes app state binds a computed with `get` from the store and `set` that runs a command (`src/settings/ModeSwitch.vue`). Task fields commit through commands on change (`OvInlineText` → `task.update`).

## Services and stores

- Core components get services with `useServices()` from `src/app/services.ts` and stores with `useSettings()` / `useWorkspaceStore()`.
- Plugin components get everything through their `ctx` prop; never `useServices()`.
- Core objects that are not reactive (command registry, plugin host, domain events) expose an `Emitter`. Subscribe in a composable and dispose in `onScopeDispose`.

## VueUse first

Before writing a listener, timer, media query, observer or storage code by hand, use the matching helper from `@vueuse/core`.

| Need                                     | Use                                                                                                                                                           | In this repository                                                             |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| DOM/window event                         | `useEventListener`                                                                                                                                            | `src/commands/keybindings.ts`                                                  |
| Light/dark, OS preference                | `useColorMode`                                                                                                                                                | `src/settings/settingsStore.ts`                                                |
| Timeout / interval                       | `useTimeoutFn` / `useIntervalFn`                                                                                                                              | `src/toast/toasts.ts`                                                          |
| Click outside, Escape, position          | `onClickOutside`, `onKeyStroke`, `useAnchorRect` (measures only while open; `useElementBounding` on hundreds of closed pickers forces layout on every scroll) | `src/shared/ui/OvPopover.vue`                                                  |
| Cleanup that may run outside a component | `tryOnScopeDispose`                                                                                                                                           | `src/plugin-host/usePluginList.ts`                                             |
| Deep or debounced watch                  | `watchDeep`, `watchDebounced`                                                                                                                                 | `src/settings/settingsStore.ts`, autosave in `src/workspace/startWorkspace.ts` |
| Size, visibility, media query            | `useElementSize`, `useIntersectionObserver`, `useMediaQuery`                                                                                                  | –                                                                              |

- Vue itself first where it has the API: `useTemplateRef`, `useId`, `defineModel`.
- No `localStorage` through `useStorage` for app state: settings, workspaces and plugin data go to IndexedDB. `useColorMode` runs with `storageKey: null`.
- Pure core code (`src/commands/history.ts`, `src/workspace/queries.ts`, the plugin host) stays free of Vue components so tests can use it directly.

## Templates

- `v-for` always has a stable `:key` from the data (the record id).
- Never `v-if` and `v-for` on the same element: filter in a `computed`.
- Never `v-html` except `OvMarkdown` and the logo (trusted repository file).
- Icons get `aria-hidden` (default of `OvIcon`); the button carries the name.
- Long lists (hundreds of tasks): compute groups once in a `computed` from a query, not per row.

## Testing hooks

Elements that tests use get a `data-testid`; tours point at `data-tour` attributes. Library components accept a prefix for generated ids (`testIdPrefix` on `OvSegmentedControl`).
