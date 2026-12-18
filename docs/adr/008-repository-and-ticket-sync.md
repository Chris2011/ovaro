# ADR-008: Repository and ticket sync

- **Status:** accepted (builds on [ADR-005](005-local-first-and-sync.md))
- **Date:** 2026-12-03

## Context

Teams keep their tickets in GitHub, GitLab, Bitbucket or Jira and want to plan them in Ovaro next to the rest of
their work. The code, pull requests and discussions belong in those apps; only the tickets are tasks. Some want a
lasting sync, others only a one-time import.

## Decision

1. **One plugin, four providers** (`issue-sync`). A small provider interface (repositories, issues, open activity,
   create, update) per service; one merge engine and one page for all. A repository (or Jira project) becomes a
   project, an issue a task: title, description, done, labels (as tags).
2. **Pull requests, merge requests and discussions stay there.** The project's Repository tab lists the open ones,
   fetched when it is opened, each with a link. Code is never fetched.
3. **Import, then choose.** The import asks whether both sides keep syncing; the project's sync can be switched on and
   off any time. Off, nothing goes in or out (`Project.source.paused` – the sidebar then lists it with its team, not
   under "Synced with …").
4. **Three-way merge, nothing overwritten.** Each link keeps the values of the last sync as the base. Changed on one
   side: that side wins. Changed on both: a conflict the user settles; until then each side keeps its own value. A
   change made while the sync is off keeps its old base, so it goes out once the sync is on.
5. **Nothing is deleted on the other side.** A deleted task only drops the link; a task whose issue is gone stays as it
   is and keeps its link, so it does not go out as a new issue.
6. **Tokens stay on the device** (plugin storage), never in the workspace document, so team sync never shares them.
   The services are called directly from the browser; GitHub, GitLab and Bitbucket allow that. Jira Cloud does not
   (no CORS for other sites), so a Jira account can go through the team's sync server: `POST /relay` takes the call
   (`url`, `method`, `headers`, `body`) from any member token of that server and sends the service's answer back
   as it is. The account stores the server and token from a team-sync invite code. The relay is no open proxy: only
   https, only `*.atlassian.net` and the hosts in `OVARO_RELAY_HOSTS`, only the headers Authorization, Accept and
   Content-Type, no redirects; its own refusals carry `X-Ovaro-Relay-Error`. The Jira token passes through the
   server but is never stored there.

## Consequences

- Live projects sync every 5 minutes and shortly after task changes; the provider APIs' rate limits are far away for
  a team's repositories (at most 10 pages of 100 per list).
- Assignees and milestones are two more merged fields. A person of the service is a person here: found by name, or a
  new profile, remembered per account. A milestone (Jira: the first fix version) is the section of that name; the
  first section means none. A person or section the service does not know holds the old value, so nothing goes out
  that it could not take.
- Comments are added, never changed or deleted, on either side. They are read only for issues whose `updatedAt`
  moved (and that have comments), so a sync stays a handful of calls. A comment made here goes out under the token's
  account, with the author's name in front when it was someone else.
- Instant updates are webhooks through the sync server: the app makes up a long random key per project, the user adds
  `<server>/hooks/<key>` to the repository (or Jira) settings, and the browser listens at `/hooks/<key>/events` with a
  member token. The key is the only secret of the signal; the server stores nothing and passes on no content – only
  "something changed", then the browser syncs the project as usual (signals within 2 s make one sync). Our own
  changes come back as a signal too; that sync finds nothing to do. Asana's webhooks (handshake, created through its
  API) are not part of this.
- **Redmine and Trello** (2026-12-18, issue-sync 1.5.0) fit the same provider interface. A Trello list is the milestone
  of its cards, so a board's lists are the sections (`Provider.sections`), the first one included. Start and due date are
  merged fields too, and a service leaves out what it does not have (`undefined`): that field never syncs. Redmine has no
  CORS and goes through the relay, the API key as the user name of the Authorization header. Neither has pull requests
  nor a webhook a person could add, so no Repository tab and no instant updates (`TICKETS_ONLY`).
- **Miro** has no tickets to sync. Its plugin (`miro`) shows a board in a frame; the server's Content-Security-Policy
  allows `frame-src https://miro.com` and nothing else.
