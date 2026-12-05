# Rules

![Rules](../../../../docs/screenshots/rules.png)

Automations for projects: **when** something happens to a task (trigger), **check if** the conditions hold, then **do this** (up to 20 actions).

- Page `/rules` (Workflow hub, "Automations"); project menu "Rules" opens it filtered to the project.
- Commands: `rule.create`, `rule.update`, `rule.delete`, `rule.toggle`, `rules.openBuilder` (`{ projectId, sectionId?, ruleId? }`), `rules.trigger` (hand over a domain event, e.g. `form.submitted`), `rules.run`, `rules.recordRun`.
- Matching and planning are pure (`engine.ts`, tested in `test/unit/rules.test.ts`); actions run through core commands.
- `set-assignee` with user id `round-robin` assigns the project members in turn (rotation in plugin storage).
