# ADR-006: Patch undo

- **Status:** accepted (replaces decision 3 of [ADR-004](004-workspace-document.md))
- **Date:** 2026-12-03

## Context

ADR-004 kept every undo step as two clones of the whole workspace document (before and after). That was simple, but
it grew with the workspace: at 10 000 tasks one step cost about 260 ms and two copies of a 3 MB document, so 100 steps
held some 600 MB. Undo also wrote the whole old document back – a change the app made on its own in the meantime (a
notification, a default dashboard) went with it.

## Decision

1. A transaction still clones the document **before** the command (one JSON clone) and compares it with the live
   document **after** it. It keeps only the **patches**: each changed path with its value before and after
   (`src/commands/patches.ts`). Plain objects are compared key by key; arrays (`taskIds` …) count as one value.
2. Undo writes the values before back at those paths, redo the values after – **into the reactive document**, so only
   the views of changed values update, and anything else that changed in the meantime stays.
3. Silent transactions (`undoable: 'silent'`) stay as they were: saved, no step.
4. A failing command still rolls back with the clone from before.

## Consequences

- At 10 000 tasks a step costs about 64 ms (most of it the one clone) and memory only for what changed.
- Undoing an older step after a newer one changed the same path writes the old value over it, like before.
- **Limit:** the clone before each command stays. Below about 50 000 tasks this is fine; above that, track writes
  (copy-on-write proxy) instead of cloning.
