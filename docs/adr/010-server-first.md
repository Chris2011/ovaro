# ADR-010: Server first – PostgreSQL, sign-in and task numbers

- **Status:** accepted (replaces [ADR-005](005-local-first-and-sync.md); takes the change protocol of
  [ADR-007](007-sync-server.md) into the core)
- **Date:** 2026-12-07

## Context

Up to 0.3.0 Ovaro kept everything in the browser (IndexedDB) and synced with a team server only on request (team
sync, invite tokens). People want to open their work on every device and work with others under their own account –
data that lives in one browser does neither.

## Decision

1. **The Ovaro server is part of the core** (`server/`, Node 22): it serves the app, its sign-in and its API; nothing
   is stored in the browser. The app talks to it through one interface (`src/backend/`): `serverBackend` in Ovaro,
   `memoryBackend` in the demo on the web and in unit tests.
2. **PostgreSQL** holds the data. A workspace stays one document (ADR-004) but is kept as one row per record
   (`records`: a task, a project, a person …, value JSONB, any shape) plus its root values, so a change writes only
   what it touches. Accounts, identities, sessions, per-account settings and plugin data, and the log of changes have
   tables of their own. The schema migrates itself at start (`server/db.ts`).
3. **Changes are patches** (ADR-006, ADR-007): the app sends each step's patches with the values it saw; the server
   applies a patch only where its value still equals that one – otherwise its value wins and the app shows a note.
   Each accepted change gets the next revision and goes live to every other open window (Server-Sent Events); a
   window that was away catches up from the log or loads the document again.
4. **Sign-in with OpenID Connect** – Google first, any other provider (`OVARO_OIDC_*`) without changes; authorization
   code flow with PKCE, sessions as HttpOnly cookies (only their hash in the database). Ovaro keeps no passwords.
   Changing API calls need the header `X-Ovaro: 1`, so another site cannot use the cookie.
5. **Who may open a workspace:** an account whose verified e-mail address is a person of it. Adding a person with an
   address is the invitation; the person's role (admin, member, guest) decides what they may change. Only admins
   change roles and addresses; guests change nothing. Who may sign in at all: an invited address or one of
   `OVARO_ALLOWED_EMAILS`.
6. **Task numbers:** the server numbers every task of a workspace (`#123`, never reused). In descriptions and comments
   `#` offers tasks and inserts a Markdown link `[#123 Name](task:<id>)`; `@` stays for people. The linked task lists
   where it is mentioned.
7. **Delivery:** one Docker image (server plus app) and `compose.yaml` with PostgreSQL – what Coolify deploys. The demo
   on GitHub Pages keeps running without a server, in memory. The desktop app is paused until it opens an Ovaro
   server.

## Consequences

- Every device and every teammate sees the same data, live; backups are database backups.
- Ovaro needs a running server: without it the app shows the sign-in page with "not reachable". Changes made while the
  connection drops wait in the open window and go out when it is back; a reload in that time loses them (the browser
  asks first).
- Team sync and its invite codes are gone; the relay and the webhooks of ADR-008 moved into the Ovaro server and use
  the session.
- Workspaces a browser still holds from before can be uploaded once ("Upload to the server"); the copy in the browser
  is deleted only on a second click.
- The dev server needs the Ovaro server and a database (`npm run db`, `npm run server`); tests need PostgreSQL too.
