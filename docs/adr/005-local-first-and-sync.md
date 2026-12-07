# ADR-005: Local first, sync later

- **Status:** replaced by [ADR-010](010-server-first.md) (Ovaro 0.4.0: server first); decision 4 (sync server) made in [ADR-007](007-sync-server.md); connectors to other apps in [ADR-008](008-repository-and-ticket-sync.md)
- **Date:** 2026-12-01

## Context

Work-management tools are team tools: several people edit the same projects at the same time. A server with
accounts, permissions and real-time sync is a large project of its own (hosting, security, conflict handling,
privacy). Ovaro wants to be useful from the first day, offline, without an account, and without sending anyone's
work to a server.

## Decision

1. **Now: local only.** Everything runs and is stored in the browser (IndexedDB through Dexie, `src/shared/storage/db.ts`).
   No account, no server, no tracking. Network access happens only when the user turns on a feature that needs it
   (the AI assistant talks to the user's own local model server; its model search asks a public model list).
2. **Teammates are local profiles.** People in a workspace are `User` records (`src/workspace/types.ts`); one of them is
   the person at this device (`Workspace.meId`). Assigning, mentioning, following and the inbox work between these
   profiles, so a team can plan together on one device, and a person can plan for a team. The UI says that the
   workspace is local.
3. **Sharing between devices** works through files for now: the Ovaro backup (the whole workspace as JSON in a `.ovaro` file) and the project formats (JSON, CSV, Trello import, iCalendar export).
4. **Later (phase P13): a sync server** – multi-user, real time, accounts and permissions. It builds on the command
   boundary and on patch-based undo (ADR-004): every command produces patches, the client sends them, the server
   orders and distributes them, clients rebase their open changes. Whether the server keeps plain patches, a CRDT or
   operational transforms is decided then, in its own ADR.
5. Nothing in the client may assume that the local device is the only writer forever: ids are random (`newId()`,
   time + random bits), everything links by id, and changes go through commands.

## Consequences

- Ovaro works offline and keeps data private by design; there is nothing to sign up for.
- Real team collaboration across devices waits for P13. Until then the docs and the UI must not promise it.
- The roles (`admin`, `member`, `guest`) and privacy settings in the model are stored and shown, but only a server
  can enforce them; locally they are a planning aid, not a security boundary.
- Domain events and commands are already the shape a sync protocol needs, so the client changes little when the
  server comes.
