---
title: Testing
sources: [.claude/skills/vue-testing-best-practices/SKILL.md, vitest.config.ts, playwright.config.ts, test/setup.ts, test/unit/workspace.test.ts, test/unit/uiLibrary.test.ts, test/unit/versions.test.ts]
updated: 2026-12-01
---

# Testing

- Storybook stories of components that read the workspace (task widgets) use `storyWorkspace()` from `.storybook/storyApp.ts`: a small sample workspace in the store, and commands that only log.
- E2E: move inside the app with the router (`$router.push`), not `page.goto`, right after a change – a reload can come before the autosave.

## What runs where

| Kind    | Tool                                                  | Files                 | Covers                                                                                                         |
| ------- | ----------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------- |
| Unit    | Vitest 5, happy-dom, fake-indexeddb (`test/setup.ts`) | `test/unit/*.test.ts` | workspace commands and queries, undo, formats, plugin host, services, palette, help, plugin logic; guard tests |
| Browser | Playwright with the installed Chrome                  | `test/e2e/*.spec.ts`  | real flows through the UI, desktop and 375 px                                                                  |

`npm run test` and `npm run test:e2e` must both be green before a change is done.

- Unit tests run with a 15 s timeout (`vitest.config.ts`): a busy machine slowed file-reading tests at random.
- E2E runs against a development build (`vite build --mode development`, served by `vite preview` on port 5298) with 4 workers and 60 s per test; specs that need the dev server (remote API bridge, AI proxy: `remote.spec.ts`) run in the project `chrome-dev` on port 5299 (`playwright.config.ts`). A test that times out at random is load, not logic: run it alone before changing it.
- `PW_CHANNEL=chromium` uses Playwright's own browser after `npx playwright install chromium`.

## Guard tests

| Test                             | Guards                                                                                                                                                                                             |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `test/unit/boundaries.test.ts`   | package by feature, plugin imports, no barrels inside features                                                                                                                                     |
| `test/unit/uiLibrary.test.ts`    | no raw controls or daisyUI classes outside `src/shared/ui/`; one story per component. It matches words like `card`, `menu`, `badge`, `tabs` in any `class="…"` – name your own classes differently |
| `test/unit/translations.test.ts` | every `i18n/en.json` has a `de.json` with the same keys                                                                                                                                            |
| `test/unit/versions.test.ts`     | package.json = newest root changelog section; each plugin's manifest version = newest section of its `CHANGELOG.md`; each plugin folder has a row in the root `CHANGELOG.md`                       |
| `test/unit/tooling.test.ts`      | scripts take folders, not shell globs                                                                                                                                                              |

## Rules

- Test behaviour through the public API: run commands and read the store. The pattern is `setup()` in `test/unit/workspace.test.ts`: fresh Pinia, `store.ws = createWorkspace('Test')`, `createWorkspaceHistory(store)`, a `CommandRegistry` with `history.transact`, the feature's `register…Commands`, and a `run` helper that throws on `{ ok: false }`. Do not reach into private fields.
- Check undo for every new undoable command: run it, `history.undo()`, expect the old state.
- Every `AppError` code a command can throw has a test that checks the code (`test/unit/appCommands.test.ts`).
- Every bug fix gets a test that fails without the fix.
- Pure functions get table-style tests (`test/unit/fuzzyScore.test.ts`); file formats get a round trip or a small fixture written in the test (`test/unit/csv.test.ts`, `test/unit/trello.test.ts`).
- Storage tests use a fresh database name per test: ``new OvaroDb(`test-${Math.random()}`)`` (`test/unit/workspace.test.ts`).
- Demo data is a fixture too: `createDemoWorkspace` must pass `migrateWorkspace`.
- Plugins with a service or commands get a test through a real plugin host (`test/unit/plugins.test.ts`, `test/unit/services.test.ts`).
- Library components with behaviour get a component test with `@vue/test-utils` (`mount`, `trigger`, `emitted`).
- Browser tests find elements by role and visible text first, `data-testid` second. Never by CSS classes: daisyUI classes may change.
- Each phase adds at least one browser test for its main flow.
