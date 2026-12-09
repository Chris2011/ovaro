# Repositories and tickets

![Repositories and tickets](../../docs/screenshots/issue-sync.png)

**More › GitHub, GitLab & co.** connects GitHub (also Enterprise), GitLab (also self-hosted), Bitbucket and Jira. A
repository (or Jira project) becomes an Ovaro project, its issues its tasks: name, description, done, labels as tags,
assignees as people, milestones (Jira: fix versions) as sections, and comments both ways.

- **Keep syncing or not** – at the import and any time later. On: changes go both ways (a three-way merge; changes on
  both sides become conflicts you settle, nothing is overwritten), new tasks become issues. Off: the project stays as
  imported. Nothing is ever deleted on the other side.
- **Sync all** syncs every project whose sync is on; live projects also sync every five minutes and shortly after
  you change a task.
- **Instant updates** – a webhook address on the Ovaro server per project (`<Ovaro address>/hooks/<key>`): the
  service signals a change, the project syncs at once.
- **Links to issues** – `#gh`, `#gl`, `#bb` or `#jira` in a description or comment lists the imported issues of that
  service, grouped by project (the open one first); picking one inserts a link to the issue (`linkIssues.ts`).
- **Repository tab** – the open pull requests (merge requests) and discussions, with a link; they stay where they are.
- **Jira Cloud** goes through the Ovaro server's relay (`/api/relay`) by itself; other hosts only when they are in
  `OVARO_RELAY_HOSTS`.

Tokens are kept with the account on the Ovaro server (plugin storage), never in the workspace. Design: ADR-008. Code: `engine.ts` (merge,
tested in `test/unit/issueSync.test.ts`), `providers.ts` (the four APIs), `hooks.ts` (instant updates).
