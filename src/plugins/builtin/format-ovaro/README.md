# Plugin `format-ovaro`

![Backup (.ovaro)](../../../../docs/screenshots/data.png)

Ovaro's own file format: the whole workspace as JSON in a `.ovaro` file.

- Registers the data format `ovaro` (scope `workspace`) with the `formats` service; `read` returns
  `{ kind: 'workspace' }`, which the core validates, migrates and opens as a new workspace (new id).
- Adds the settings section "Backup & restore" with two buttons: `data.export { formatId: 'ovaro' }` and
  `data.import { formatId: 'ovaro' }`.
