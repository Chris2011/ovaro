# Team sync

![Team sync](../../../../docs/screenshots/team-sync.png)

**More › Team sync** shares a workspace through a sync server you run yourself (`npm run sync-server`): upload it
with the server's admin token, hand each person their invite code, and everyone works in the same workspace – live,
and offline too (changes wait and go when the server is back). When two people change the same thing, the first
change wins and the other is told; guests read only.

Design: ADR-007. Code: `client.ts` (send, receive, refused changes – tested in `test/unit/syncServer.test.ts` against
the real server in `server/`).
