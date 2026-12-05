# Working together

**More › Team sync** shares a workspace through a sync server you run yourself:

1. Start the server: `npm run sync-server` (port 8787, data in `server-data/`; see
   [CONTRIBUTING](../../CONTRIBUTING.md#sync-server)). Its first start prints the admin token once. Put it behind
   HTTPS when other machines reach it.
2. In Ovaro: **Team sync › Upload** with the server's address and the admin token.
3. Send each person their **invite code**. They paste it in **Team sync › Join**.

Everyone then works in the same workspace – live, and offline too: changes wait and go when the server is back. When
two people change the same thing, the first change wins and the other person is told; nothing is overwritten
silently. Guests read only. More: [Team sync](../../src/plugins/builtin/team-sync/README.md).

![Team sync](../screenshots/team-sync.png)

The same server relays calls to Jira Cloud and passes on webhooks for instant updates – see [Connectors](connectors.md).
