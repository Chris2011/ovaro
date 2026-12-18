# Connectors

## Repositories and tickets

**More › GitHub, GitLab & co.** connects GitHub (also Enterprise), GitLab (also self-hosted), Bitbucket, Jira, Redmine and
Trello, with a token that is kept with your account on your Ovaro server – never in the workspace, so teammates do not see it.

- **Bring to Ovaro** turns a repository (Jira or Redmine project, Trello board) into a project: its issues become the tasks – name, description, done, labels,
  assignees (as people), milestones (as sections; in Trello the lists) and comments, with Redmine and Trello also start and due date.
- Choose whether it keeps syncing both ways (**Sync on**) or stays as it came in; switch any time. When a ticket was changed here and
  there, Ovaro shows both and you pick one – nothing is overwritten.
- **Sync all** syncs every project whose sync is on.
- **Link an issue while you write:** in a description or comment type `#gh` (GitHub), `#gl` (GitLab), `#bb`
  (Bitbucket), `#jira`, `#redmine` or `#trello` and pick one of your imported issues, grouped by project; more words filter the list.
- Pull requests, discussions and code stay where they are; the project's **Repository** tab lists the open ones.
- **Jira Cloud** does not answer web pages directly, so its calls go through your Ovaro server – nothing to set up.
  A self-hosted Jira works the same way once its host is in `OVARO_RELAY_HOSTS` ([Server and accounts](server.md)).
- **Redmine** always goes through your Ovaro server: the Redmine needs https, its REST web service on
  (**Administration › Settings › API**) and its host in `OVARO_RELAY_HOSTS`. Log in with your API access key.
- **Trello** needs an API key (from a Power-Up you make at trello.com/power-ups/admin) and a token; with the key typed
  in, Ovaro links to the page that gives you the token. Checklists, attachments and custom fields stay in Trello. To
  bring a board over once, with its checklists, import its JSON export instead ([Import and export](import-export.md)).

![Repositories and tickets](../screenshots/issue-sync.png)

### Instant updates

Live projects sync every five minutes and shortly after you change a task. For changes made _there_ to come in at
once, turn on **Instant updates** at a linked project: Ovaro shows a webhook address on your Ovaro server,
`<Ovaro address>/hooks/<key>`. Add it to the repository's webhooks (GitHub, GitLab, Bitbucket) or, for Jira, ask an
admin to add it – the page says where and which events. The service then tells the Ovaro server when an issue
changes, the server tells your browser, and the project syncs. The server keeps nothing and passes on no content; the
address's long random key is its only secret. The service must reach your Ovaro server, so it needs a public HTTPS
address for this.

More: [Repositories and tickets](../../plugins/issue-sync/README.md).

## Miro boards

With the plugin **Miro boards** a project gets a tab that shows a Miro board: **+** next to the tabs, **Miro board**,
then paste the link of the board. It is live; Miro decides who may open or change it. Ovaro keeps only the link. More:
[Miro boards](../../plugins/miro/README.md).

## Webhooks

**More › Webhooks** calls web addresses when something happens in the workspace – a task created, completed or
changed, a comment, a status update … – for an automation service or your own server, signed with a secret if you
like. They are kept with your account on your Ovaro server, not in the workspace; the AI cannot set them up. More: [Webhooks](../../plugins/webhooks/README.md).

## Asana sync

**More › Asana sync** mirrors your Asana projects into Ovaro – tasks, sections, subtasks, fields, comments,
attachments and more – and keeps them in sync both ways, or only imports them. **Sync all** brings every project of
the Asana workspace. More: [Asana sync](../../plugins/asana-sync/README.md).

![Asana sync](../screenshots/asana-sync.png)
