# ADR-007: Self-hosted sync server

- **Status:** accepted (builds on [ADR-005](005-local-first-and-sync.md) and [ADR-006](006-patch-undo.md)); its change protocol is part of the core since [ADR-010](010-server-first.md), tokens and invite codes are gone
- **Date:** 2026-12-03

## Context

Teams want to work in the same workspace from several devices at once. Ovaro stays local-first: it works offline,
and nobody's work goes to a third party. Every change is already a command, and since ADR-006 every command yields
patches (changed paths with values before and after) – the shape a sync needs.

## Decision

1. **A small server the team runs itself** (`server/`, plain Node 22, no dependencies): HTTP for requests,
   Server-Sent Events for live changes, one JSON file per workspace in a data folder. It runs on a PC, a NAS or a
   VPS; behind HTTPS (a reverse proxy) when it is reachable from outside.
2. **Tokens, no passwords.** On first start the server prints an admin token. With it a device uploads a workspace;
   the server then makes one secret invite token per person of the workspace. A device joins with its person's token
   and becomes that person (`meId` is per device and never synced). Guests may read but not change. Tokens are kept
   only as SHA-256 hashes on the server.
3. **The server orders, per value.** A client sends each step's patches with the values it saw before. The server
   applies a patch only where its current value still equals that "before" – otherwise the patch is refused for that
   path and the client gets the server's value back (and says so). So nothing is overwritten silently. Accepted
   patches get a revision number and go to every other device of the workspace.
4. **Offline:** changes made without the server wait in a queue on the device and are sent, in order, when it is back;
   refused ones are reported like above. A device that was away asks for everything since its last revision.
5. Remote patches go into the document without an undo step of their own; undo still undoes the user's own steps.

## Consequences

- Real teamwork across devices, data on the team's own machine, no new dependencies.
- The server is a single process per team: fine for small and medium teams; no horizontal scaling.
- Undoing an own step after someone else changed the same value writes the old value again (it is sent like any
  change and checked by the server like any change).
