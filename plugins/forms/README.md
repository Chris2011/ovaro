# Forms and workflow

Intake forms, and the Workflow tab that shows how tasks enter a project.

## Forms

![Forms](../../docs/screenshots/forms.png)

Intake forms of a project: every submission becomes a task.

- Pages: `/forms` (list), `/forms/<id>/edit` (builder), `/forms/<id>` (fill in).
- Commands: `form.create`, `form.update`, `form.delete`, `form.submit` (`{ id, answers }`), `form.recordSubmission`.
- Answers go to the task name, the description ("**Question:** answer") or a custom field. Rules hear about submissions through `rules.trigger`.
- Attachments: the files are attached to the task (Ovaro 0.9.0 and later), their names stand in the description.

## Workflow

![Workflow view](../../docs/screenshots/workflow.png)

The project tab "Workflow": how tasks enter the project and which rules act when they move into each section.
Rules open in the builder of the `rules` plugin (`rules.openBuilder`); without it, "Add rule" goes to `/rules`.
