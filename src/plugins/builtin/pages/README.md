# Plugin `pages`

![Pages](../../../../docs/screenshots/pages.png)

The wiki of the Knowledge hub (package `knowledge`): `/pages` and `/pages/:id`, sidebar entry "Pages", Create menu
entry "Page".

- Nested pages (`Page.parentId`) in a tree: expand/collapse, add a child, drag a page onto another to move it (onto
  the empty sidebar area: top level), search titles and text.
- Editor: inline title, icon, Markdown with toolbar (bold, italic, heading, list, checklist, link, code), "/" at the
  start of a line (heading, list, checklist, quote, code, divider, link to task), @mentions (`MentionTextarea`),
  write / side by side / preview. Text saves 0.7 s after typing stops.
- Link to a project (`projectId`), favourite (`favorite.toggle page:<id>`), comments (`ActivityFeed` + `comment.add`
  with target type `page`), download as Markdown, open checklist items to tasks.
- Commands (undoable): `page.create`, `page.update`, `page.delete` (with sub-pages, comments, favourites),
  `page.move`, `page.checklistToTasks`; plus `page.new` (Create menu) and `page.exportMarkdown`.
