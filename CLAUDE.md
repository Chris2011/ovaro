# Ovaro – working rules

Work-management app in the browser: tasks, projects, views, inbox, goals, portfolios, automation, pages – local-first,
with plugins, a command bar, the guide Ovi and a local AI assistant.
Stack: Vue 3.5, TS 6, Vite 8, Tailwind 4 + daisyUI 5, Pinia, VueUse, vue-i18n, Dexie.
Plan, architecture and progress: **[MASTERPLAN.md](MASTERPLAN.md)** – read it before any work.
Code rules (clean code, KISS, DRY, YAGNI, SOLID, workspace and commands, plugins, Vue, UI, accessibility, testing): **[docs/llm-wiki/](docs/llm-wiki/README.md)** – read the relevant pages before writing code (skill `llm-wiki`).

## Each session

1. Take the first open task of the current phase in the "Status" section of the master plan.
   Think it through first and say it in a few lines: goal, options, decision, why.
2. Implement it in small steps; after each step propose a commit (one-line Conventional Commits message, no trailers, plus files). Never commit yourself – the maintainer commits. These must be green: `npm run lint`, `npm run format:check`, `npm run build`, `npm run test`, `npm run test:e2e`, `npm run wiki:lint`. Check the UI in the browser (desktop + 375 px).
3. Raise the versions of the change with `npm run bump -- <plugin id or app>=<major|minor|patch>` and write its entries in the plugin's `CHANGELOG.md` and the root `CHANGELOG.md` (CONTRIBUTING.md › Releases); the commit that holds the change holds the versions and the MASTERPLAN update too.
4. Tick the status and add a log line (date, what, notes). Learned a new rule → wiki page + `docs/llm-wiki/log.md`.

## Fixed rules

- Keep the core small: visible features are plugins (master plan 5.1/5.2, ADR-001). Built in (`src/plugins/builtin/<id>/`) only what every team needs from the first day; everything else is an installable package in `plugins/<id>/` (ADR-009). Every plugin names an icon (`manifest.icon`). They fill the shell through slots (`registerNavItem`, `registerProjectView`, `registerTaskSection`, `registerCreateItem`, `registerProjectMenuItem`) and services (`home`, `formats`, `workspace` …).
- Package by feature, not by layer (ADR-002): everything of a feature (view, components, composables, store, commands, repository) in one folder in `src/`. Generic code without a feature in `src/shared/`, which imports no feature. No `components/`, `composables/`, `views/`, `utils/` or `core/` folders (test `test/unit/boundaries.test.ts`).
- Separation of concerns, always: one concern per file/function/component, and code lives with the concern it serves. `src/app/startApp.ts` only wires; each feature sets itself up (`startSettings`, `startWorkspace`, `startFormats`, `startPlugins`) and registers its own commands. See `docs/llm-wiki/principles.md`.
- Commands only: every change to the workspace is an undoable command with JSON-schema `params` and an English `description` (the AI assistant and the remote API use them). Plugins write their data only through `ctx.services.get('workspace').mutate(…)` inside such a command. One JSON document per workspace with patch undo (ADR-004, ADR-006). The UI changes app state only through commands (`run(...)`), never directly in a store.
- English first: all UI texts through vue-i18n; `en.json` is the source. Translations (`de.json`) sit next to each `en.json` and every part registers its own – the core in `src/shared/i18n/`, each plugin with `ctx.i18n.registerMessages`. The `languages` plugin only chooses the language. A literal `@` (also `{ } | $`) in a text is written `{'@'}`.
- All Markdown files in the repository are English. `README.md` is for users (what Ovaro does, how to use it); everything for developers (setup, structure, rules) goes into `CONTRIBUTING.md`.
- Simple mode is the default: no jargon without a glossary entry; pro mode shows the advanced fields.
- Own brand only: no names, logos, icons, screenshots, colours or texts of other products in the app or the repository. Feature parity is fine, copying trade dress is not. The reference product is named only in `docs/research/`, in importer names ("Import from … CSV") and in the "Inspired by … – not affiliated with it" notice of the README with its legal notice (`docs/wiki/credits-and-legal.md`) – never as a slogan or comparison.
- Licences and credits: `LICENSE` (Apache-2.0) and `NOTICE` (runtime libraries and bundled assets with their licence), credits and legal notice in `docs/wiki/credits-and-legal.md`. A plugin that bundles a library gets its own hand-written `THIRD-PARTY-NOTICES.md`. New runtime library or bundled asset → update `NOTICE` and the credits. No code from GPL/AGPL projects.
- Server first (ADR-010): the data lives on the Ovaro server (`server/`, PostgreSQL), nothing in the browser; the app reaches it only through `src/backend/` (`memoryBackend` for the demo and unit tests). Sign-in with OpenID Connect; a person of a workspace with the account's e-mail address may open it. Changes go to the server as patches – never write a whole workspace.
- Architecture decisions as short ADRs in `docs/adr/`.
- New plugins follow the template `src/plugins/builtin/example/` (with a `CHANGELOG.md`, version 1.0.0), are registered in `src/plugins/index.ts` and get a row in the root `CHANGELOG.md` (test `test/unit/versions.test.ts`).
- Errors are values: commands throw `AppError` with a code; the user text lives under `errors.<code>` in `src/shared/i18n/en.json`.
- UI only from `src/shared/ui/` (`Ov*`: `OvIcon`, `OvPopover`, `OvInlineText`, `OvMarkdown` …) and daisyUI theme colours; label colours through `bgOf`/`chipOf`. No hex colours in components. Outside `src/shared/ui/` no raw `<button>`/`<input>` and no daisyUI classes – not even inside own class names like `board-card` (test `test/unit/uiLibrary.test.ts`). Markdown only through `OvMarkdown`/`renderMarkdown`. Small components, one job per component.
- Ovi (`guide`) helps, never takes over: one bubble, "Not now" and "Don't show again" always there, changes only after the user's click.
- VueUse first: listeners, timers, media queries, observers, hover/click outside etc. through `@vueuse/core` instead of by hand (table in `docs/llm-wiki/vue-components.md`).
- Plugins import from the app only `@/plugin-api` and `@/shared/ui`. Barrel files only at public boundaries (`src/shared/ui/index.ts`, `src/plugin-api.ts`), otherwise import the file directly (test `test/unit/boundaries.test.ts`).

<!-- rtk-instructions v2 -->

# Command output

Command output here is condensed to save tokens, keeping every signal and
dropping costly noise. Treat it as the complete result: run commands
normally, and batch related commands into one call to avoid extra turns.
Truncated results state their recovery path in their own output. Re-run a
command as `rtk bypass <cmd>` only when its result is unusable: empty when
output was clearly expected, contradicting its exit code, or garbled.
<!-- /rtk-instructions -->
