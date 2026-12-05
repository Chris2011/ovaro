---
title: UI and styling
sources: [https://daisyui.com/components/, src/app/styles.css, src/shared/ui/index.ts, src/shared/ui/icons.ts, src/shared/ui/colors.ts, src/shared/ui/markdown.ts, test/unit/uiLibrary.test.ts, .storybook/preview.ts]
updated: 2026-12-01
---

# UI and styling

Tailwind CSS 4 with **daisyUI 5** (CSS only) and the own library `src/shared/ui/` (`Ov*`), imported from `@/shared/ui`. The library imports nothing from the app and knows nothing about Ovaro: texts come in as props.

## The `Ov*` library

| Component                                                                                | Use for                                                                                                                                                                                                                                                                                                              |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `OvButton`                                                                               | the base button: `variant` default, primary, ghost, outline, bare; `size` xs–lg; `to` router link, `href` link                                                                                                                                                                                                       |
| `OvIconButton`                                                                           | icon-only button; `label` required (name + tooltip)                                                                                                                                                                                                                                                                  |
| `OvIcon`                                                                                 | an icon by name from `src/shared/ui/icons.ts` (Lucide): `add`, `check-circle`, `board`, `list`, `calendar`, `timeline`, `gantt`, `inbox`, `target`, `portfolio`, `rules`, `form`, `ai`, `plugin` … Unknown names fall back to `circle`. Decorative unless `label` is given; `filled` fills it (a set favourite star) |
| `OvTooltipHost`                                                                          | the one tooltip of the app (in `App.vue`): every icon-only button or link with `aria-label`, every `title` and every `data-tip` shows its text on hover and keyboard focus. Give each icon that means something a label or `data-tip` (counts: "3 subtasks")                                                         |
| `OvPopover`                                                                              | panel next to a trigger (pickers, menus): `v-model:open`, `trigger` slot with `{ open, toggle }`, teleported to `body`, closes on outside click and Escape                                                                                                                                                           |
| `OvMenu` / `OvMenuItem`                                                                  | menus; `OvMenuItem` with `to` is a link, otherwise a button (`@select`)                                                                                                                                                                                                                                              |
| `OvInlineText`                                                                           | text edited where it stands (task names, section titles): `commit` on Enter or blur, Escape restores                                                                                                                                                                                                                 |
| `OvMarkdown`                                                                             | shows Markdown safely through `renderMarkdown`                                                                                                                                                                                                                                                                       |
| `OvCheck`                                                                                | the complete control of a task; `shape` task, milestone, approval; `aria-pressed`                                                                                                                                                                                                                                    |
| `OvAvatar`, `OvChip`, `OvColorDot`                                                       | person initials in their colour; coloured pill (tag, option, status) with optional remove; colour square                                                                                                                                                                                                             |
| `OvTabs`, `OvSegmentedControl`, `OvSelect`                                               | tabs (links or `v-model`); 2–4 fixed options; native dropdown for longer lists                                                                                                                                                                                                                                       |
| `OvInput`, `OvTextarea`, `OvToggle`, `OvRange`, `OvRadio`, `OvCheckCard`, `OvChoiceCard` | form controls, all `v-model`                                                                                                                                                                                                                                                                                         |
| `OvDialog`                                                                               | modal on native `<dialog>`, `v-model:open`                                                                                                                                                                                                                                                                           |
| `OvCard`, `OvCardButton`, `OvEmpty`, `OvPageHeader`, `OvSkeleton`, `OvSkeletonRows`         | surface; clickable card from props; empty state; the page's `h1`; placeholder while loading; placeholder list rows                                                                                                                                                                                                                                                     |
| `OvAlert`, `OvBadge`, `OvInfoTip`, `OvShortcut`, `OvProgress`, `OvDock`                  | message box (`inverse`: light on dark, dark on light); status label; explained word; keyboard key; progress bar; phone dock                                                                                                                                                                                                                                    |

## Rules

- **Outside `src/shared/ui/` there are no raw `<button>`, `<input>`, `<kbd>`, `<select>` and no daisyUI component classes (`btn`, `card`, `menu`, `badge`, `tabs` …).** `test/unit/uiLibrary.test.ts` fails on one – also on your own class names that contain such a word (`board-card`, `task-menu`). Missing a building block? Add an `Ov*` component.
- Library components build on one base per control: `OvButton` (`btn`; raw `<button>` only there and in `OvDialog`), `OvInput` (every raw `<input>`), `OvSelect`, `OvShortcut`. Clickables that only look different use `<OvButton variant="bare">`. Anything that navigates is a link (`to`).
- Controls with a fixed layout take props, not slots (`OvCardButton`); add a slot only when a real caller needs free content.
- Classes per prop come from maps with full class names (`VARIANTS[variant]`, `src/shared/ui/OvButton.vue`), never built as `btn-${variant}` and never picked with ternaries: Tailwind only finds full names.
- Floating things (popovers, tooltips) go to `body` with `<Teleport>` and a fixed position (`OvPopover`), so `overflow: hidden` does not cut them.
- `OvButton` with `to`/`href`: bind `disabled` only as `true` or leave it out (`false` lands on the `<a>` as text).
- Every library component has a story next to it (`src/shared/ui/OvButton.stories.ts`), one per variant; `npm run storybook` shows both themes. The guard test checks the story exists.

## Markdown

- Descriptions, comments, pages and AI answers are Markdown. Show them only with `OvMarkdown` / `renderMarkdown` (`src/shared/ui/markdown.ts`): it escapes all HTML first, adds only its own tags and allows link targets http(s), mailto and app refs (`task:<id>`, `project:<id>` …). A mention is the name in brackets after `@`, then `(user:<id>)` – `mentionsIn` in `src/workspace/commandKit.ts` reads it.
- Never `v-html` with any other user, file, plugin or AI text. `markdownToText` gives plain text (previews, search).

## Colours and themes

- Themes `ovaro-light` and `ovaro-dark` in `src/app/styles.css`; `data-theme` on `<html>` is set by `src/settings/settingsStore.ts`. `dark:` follows the Ovaro theme.
- Use theme names only: `bg-base-100/200/300`, `text-base-content`, `text-primary`, `text-error` … Never hex or Tailwind palette colours in components. Muted text is `opacity-70`.
- Label colours (projects, tags, field options, people) are `Color` names of the model, shown with `bgOf(color)` or `chipOf(color)` from `src/shared/ui/colors.ts`, backed by the `--color-c-*` tokens (`bg-c-blue`, `text-c-red`). Add a colour in both places.
- The rail is dark in both themes: `bg-rail`, `text-rail-content`, `bg-rail-active` (`src/shell/AppRail.vue`). The brand gradient is `--color-brand-from/via/to` (logo, Ovi).
- Motion: short and soft, 150–250 ms ease-out. Clickable things ease by themselves (base layer in `src/app/styles.css`); things that appear use `motion-safe:animate-[ov-fade-in_200ms_ease-out]` or `ov-fade-up`, or a `<Transition>` with Tailwind classes; a chevron turns with `-rotate-90` instead of swapping icons. `prefers-reduced-motion` switches all of it off.
- Logo: `src/shell/logo.svg`, inlined by `src/shell/AppLogo.vue`. It is Ovaro's own mark; never draw or copy marks of other products.

## Layout

- Rail (hubs) + hub sidebar (`Tab+O` collapses it) + top bar + page + task pane (`src/app/App.vue`). Pages scroll inside `main`; the task pane slides in on the right.
- Dense like a work tool, but targets stay at least 24 px (WCAG 2.2 AA), main actions on phones 44 px. Check at 375 px: no horizontal page scroll; wide tables scroll inside their own box.
- Fonts: `font-display` (Fredoka) for headings and the wordmark, system UI for everything else; base size 14 px.
- Cursor: a base rule in `src/app/styles.css` gives buttons, links and ARIA roles the hand. Use those elements or roles instead of `cursor-*`.
- Nothing may jump: reserve room for messages and details that appear (`min-h-*`, `invisible`, one fixed slot).
