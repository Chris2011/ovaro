# Forms

![Forms](../../../../docs/screenshots/forms.png)

Intake forms of a project: every submission becomes a task.

- Pages: `/forms` (list), `/forms/<id>/edit` (builder), `/forms/<id>` (fill in).
- Commands: `form.create`, `form.update`, `form.delete`, `form.submit` (`{ id, answers }`), `form.recordSubmission`.
- Answers go to the task name, the description ("**Question:** answer") or a custom field. Rules hear about submissions through `rules.trigger`.
- Attachments: only the file names are kept for now.
