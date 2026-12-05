# Templates

![Templates](../../../../docs/screenshots/templates.png)

Project and task templates, and the field library.

- Pages: `/templates` (gallery) and `/templates/fields` (custom fields).
- Commands: `template.saveProject`, `template.apply`, `template.create`, `template.saveTask`, `template.update`, `template.delete`, `template.applyTask`, `templates.saveField`.
- Snapshot and apply logic is pure (`snapshot.ts`, tested in `test/unit/templates.test.ts`). Dates are stored as days from a base.
