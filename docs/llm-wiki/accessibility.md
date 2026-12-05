---
title: Accessibility
sources: [.claude/skills/accessibility/SKILL.md, https://www.w3.org/TR/WCAG22/, src/app/App.vue, src/shared/ui/OvDialog.vue, src/shared/ui/OvCheck.vue, src/commands/keybindings.ts]
updated: 2026-12-01
---

# Accessibility

Target: WCAG 2.2 AA. Ovaro is a tool people use all day, many of them from the keyboard or with a screen reader. General rules: skill `accessibility`.

## Always

- Native elements first: `<button>`, `<a>`, `<input>`, `<dialog>`. ARIA only where no element exists (radio group of buttons in `src/shared/ui/OvSegmentedControl.vue`).
- Every control has a name. Icon-only buttons use `OvIconButton`, which requires `label`; `OvCheck` requires `label` and sends its state as `aria-pressed`.
- Visible focus: `:focus-visible` outline in `src/app/styles.css`. Never remove it.
- Skip link to `#main` (`src/app/App.vue`). One `h1` per page (`OvPageHeader`).
- `lang` on `<html>` matches the UI language.
- Respect `prefers-reduced-motion` (global rule in `src/app/styles.css`; Ovi's animations too).
- Errors and toasts: `role="alert"` for errors, `role="status"` otherwise (`src/toast/ToastItem.vue`).

## Work-management specific

- Everything works from the keyboard: every action is a command, reachable from the command bar (`Mod+K`). Shortcuts never replace a visible control; `?` lists them all.
- Tab chords (`Tab+Q`) keep Tab's normal job: Tab alone still moves the focus, and chords do nothing while a text field has focus (`src/commands/keybindings.ts`).
- Drag and drop always has a keyboard or menu alternative (move to section, reorder, change date).
- Never colour alone: overdue dates, statuses and label colours also have text or an icon. A colour chip carries its name.
- Opening the task pane moves focus into it; closing it (Escape) returns focus to the row that opened it. Popovers move focus in and back (`src/shared/ui/OvPopover.vue`).
- Live changes the user did not make (AI results, imports, Ovi) are announced through a toast or a status region, not only by moving content.
- Dense lists keep readable contrast in both themes; muted text (`opacity-70`) only for secondary information.

## Check

- Keyboard only: Tab through the page, open the command bar with `Mod+K`, a task with Enter, close with Escape.
- 375 px width and 200 % zoom without lost content.
- Lighthouse or axe for the automatic part; a passing score is not conformance.
