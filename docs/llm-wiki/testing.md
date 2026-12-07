---
title: Testing
sources: [.claude/skills/vue-testing-best-practices/SKILL.md, vitest.config.ts, playwright.config.ts, test/setup.ts, test/e2e/fixtures.ts, src/backend/memoryBackend.ts, test/unit/server.test.ts, test/unit/workspace.test.ts, test/unit/uiLibrary.test.ts, test/unit/versions.test.ts]
updated: 2026-12-07
---

# Testing

- Storybook stories of components that read the workspace (task widgets) use `storyWorkspace()` from `.storybook/storyApp.ts`: a small sample workspace in the store, and commands that only log.
- E2E: move inside the app with the router (`$router.push`), not `page.goto`, right after a change – a reload can come before the change reached the server.

## What runs where

| Kind    | Tool                                                               | Files                 | Covers                                                                                                                             |
| ------- | ------------------------------------------------------------------ | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Unit    | Vitest 5, happy-dom, the memory backend                            | `test/unit/*.test.ts` | workspace commands and queries, undo, formats, plugin host, services, palette, help, plugin logic, the server's rules; guard tests |
| Browser | Playwright with the installed Chrome, the Ovaro server, PostgreSQL | `test/e2e/*.spec.ts`  | real flows through the UI, desktop and 375 px                                                                                      |

`npm run test` and `npm run test:e2e` must both be green before a change is done.

- Unit tests run with a 15 s timeout (`vitest.config.ts`): a busy machine slowed file-reading tests at random.
- Unit tests need no server: code that stores something takes a `Backend`, and tests pass `createMemoryBackend()` (`src/backend/memoryBackend.ts`), which applies changes and numbers tasks like the server. `test/setup.ts` still loads fake-indexeddb for the upload of old browser data.
- The HTTP part of `test/unit/server.test.ts` runs only with `OVARO_TEST_DATABASE_URL` set (e.g. `postgres://ovaro:ovaro@localhost:5432/ovaro_test`, the database `npm run db` makes); without it, it is skipped.
- E2E runs against a development build (`vite build --mode development`) served by the Ovaro server on port 5298, with a real PostgreSQL (`OVARO_TEST_DATABASE_URL`, default `postgres://ovaro:ovaro@localhost:5432/ovaro_test`), 4 workers and 60 s per test (`playwright.config.ts`). Import `test` and `expect` from `test/e2e/fixtures.ts`: every test signs in as a new account (development sign-in), so tests share the database but not their data. A test that times out at random is load, not logic: run it alone before changing it.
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
- Storage tests use a fresh `createMemoryBackend()` per test (`test/unit/workspace.test.ts`); rules the server enforces (who may change what, task numbers) are tested on `server/workspaceDoc.ts` directly (`test/unit/server.test.ts`).
- Demo data is a fixture too: `createDemoWorkspace` must pass `migrateWorkspace`.
- Plugins with a service or commands get a test through a real plugin host (`test/unit/plugins.test.ts`, `test/unit/services.test.ts`).
- Library components with behaviour get a component test with `@vue/test-utils` (`mount`, `trigger`, `emitted`).
- Browser tests find elements by role and visible text first, `data-testid` second. Never by CSS classes: daisyUI classes may change.
- Each phase adds at least one browser test for its main flow.
