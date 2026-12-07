---
title: Log
sources: []
updated: 2026-12-07
---

# Log

Newest first. One line per change: date, what, why.

- 2026-12-07: Project conventions: server first (ADR-010) – data only through `src/backend/` (server, or memory in the demo and unit tests), never IndexedDB; changes reach the server as patches of commands; tests that need the server use PostgreSQL (OVARO_TEST_DATABASE_URL) and sign in as a new account each. The user wants the same data on every device and accounts for the team.
- 2026-12-07: Project conventions: what belongs together is one plugin – merge when two share data or code or a team nearly always wants both; keep apart when they ask for different rights or serve different people. A merged plugin keeps each part's i18n namespace and command ids, and an old id goes into `MERGED_INTO` (`src/plugin-host/mergedPlugins.ts`). The user found one plugin per feature too many.
- 2026-12-06: Project conventions: built in only what every team needs from the first day; other features are installable packages in `plugins/<id>/` (they may import `vue`, `vue-i18n`, `vue-router`, `@/plugin-api`, `@/shared/ui`), every plugin names an icon (ADR-009). The user wanted a lean core and a portal of installable plugins like Shap3D.ai's.
- 2026-12-05: Project conventions: the README may say "Inspired by Asana – not affiliated with it" (like Shap3D.ai's notice), backed by the legal notice; never a slogan or comparison with the name. The user wanted the reference named; a comparison with a trademark is a legal risk.
- 2026-12-03: Workspace: sync goes through `ctx.services.get('workspace')` – `onPatches` for own changes, `applyRemote` for others (never during a command, no undo step), `adopt` for a whole document; `meId` and `id` never leave the device (ADR-007).
- 2026-12-03: Workspace: undo keeps patches and writes them into the reactive store (ADR-006). Two clones per step cost 260 ms and 6 MB at 10 000 tasks, and undo took back what the app changed meanwhile.
- 2026-12-03: Testing: stories of store-reading components use `storyWorkspace()`; E2E navigates with the router right after changes (a reload lost a new project before the autosave).
- 2026-12-03: Plugins and commands: a change the app makes on its own (a notification, a default, a data move) runs as `undoable: 'silent'` – saved, but no undo step, so Undo undoes the user's last step. A page transition with `mode="out-in"` can hang without animation frames: fade pages with a CSS animation instead.
- 2026-12-02: Plugins: `AddFieldPopover` joins the core widgets in the plugin API (list column and the project's Customize panel use the same one); pickers take a `trigger` slot when their own button does not fit (Share: "Add member").
- 2026-12-02: UI and styling: motion is short and soft (150–250 ms, ease-out): base transitions in `styles.css`, `ov-fade-in`/`ov-fade-up` keyframes behind `motion-safe:`, a chevron turns (`-rotate-90`) instead of swapping icons. The user found the app too abrupt.
- 2026-12-02: UI and styling: `OvSkeleton` and `OvSkeletonRows` for content that loads; `OvAlert tone="inverse"` stands out in both themes. Format only with `npm run format` (src, test, scripts): `oxfmt .` rewrites Markdown front matter and breaks the wiki lint.
- 2026-12-02: Plugins: logic two views share (auto-shift of Timeline and Gantt) lives in the core and goes out through the plugin API; `ViewToolbar` takes a view's own controls in its default slot. The Timeline needed the Gantt's shift without importing another plugin.
- 2026-12-02: UI and styling: `OvTooltipHost` gives every icon a tooltip from its `aria-label`, `title` or `data-tip`; `OvIcon filled` for a set favourite star. The user could not tell what icons meant.
- 2026-12-02: Performance of long lists: no deep watch on the workspace (autosave listens to `history.changed`), positions measured only while a popover is open (`useAnchorRect`), counts computed once per list and passed to rows.
- 2026-12-01: Project conventions + Testing: never "card" (or another daisyUI word) in your own class names – `test/unit/uiLibrary.test.ts` reads `board-card` as the daisyUI class.
- 2026-12-01: Project conventions: a literal `@` in an i18n text is `{'@'}` – vue-i18n read "@Erwähnt" in the inbox as a linked message and the render failed.
- 2026-12-01: Plugins: shell slots (`registerNavItem`, `registerProjectView`, `registerTaskSection`, `registerCreateItem`, `registerProjectMenuItem`, `openTask`), core task widgets and `useViewConfig` from `@/plugin-api`, services `workspace`, `formats`, `home`, `ai`; Ovi never takes over (dismiss for today or forever).
- 2026-12-01: New page Workspace and commands: one JSON document per workspace, snapshot undo with a JSON clone, `workspace.mutate` only inside undoable commands, JSON-schema params and an English description on every command, domain events, autosave, several workspaces (ADR-004).
- 2026-12-01: UI and styling: `Ov*` library (OvIcon names, OvPopover, OvInlineText, OvMarkdown with the safe `renderMarkdown`, OvCheck, OvChip, OvAvatar), label colours through `bgOf`/`chipOf` and `--color-c-*`, rail colours.
- 2026-12-01: Whole wiki rewritten for Ovaro: every rule and file path now describes the work-management app. Everything about audio, microphone, MIDI, songs, home tiles, header items, instrument packages and the logo script is gone – it belonged to Tonwerk, whose architecture Ovaro took over.
- 2026-11-14 – 2026-11-30: History of the Tonwerk wiki this one was copied from (package by feature, `Ov*` library guard tests, services by id, versions per plugin, hooks, Storybook, help and tours). Its rules that still hold are folded into the pages above.
