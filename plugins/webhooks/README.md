# Webhooks

![Webhooks](../../docs/screenshots/webhooks.png)

**More › Webhooks**: when something happens in the workspace, Ovaro calls the web addresses you add – an automation
service, a chat bot, your team's own server. Choose the events (task created, completed, changed, assigned or
deleted, comment added, project created, status update posted, form submitted – or all of them), and optionally a
secret.

Each call is a `POST` with JSON:

```json
{
  "event": "task.completed",
  "at": "2026-12-05T10:00:00.000Z",
  "workspace": { "id": "…", "name": "Lumen Studio" },
  "data": { "type": "task.completed", "taskId": "…", "completed": true },
  "task": {
    "id": "…",
    "name": "Write the product texts",
    "completed": true,
    "dueOn": "2026-12-10",
    "assignee": "Lea Becker",
    "projects": ["Website relaunch"]
  }
}
```

Headers: `X-Ovaro-Event` (the event) and, with a secret, `X-Ovaro-Signature: sha256=<hex>` – the HMAC-SHA256 of the
body with the secret. The receiver must allow calls from web pages (CORS); the page lists the latest calls and what
came back. **Test** sends a `ping`.

- A task made without a name ("Add task") is announced once it has one, so `task.created` carries its name.
- Calls go out from the browser while Ovaro is open – not from a server, and not when Ovaro is closed.
- Only `https://` addresses (plain `http://` only to this computer, for trying a receiver out).
- The webhooks are kept with your account on the Ovaro server (plugin storage, per workspace), not in the workspace
  – teammates do not see their addresses or secrets.
- Their commands are not offered to the AI assistant or the remote API: no instruction hidden in a task or a page can
  make the AI send the workspace somewhere.

Code: `webhooks.ts` (payload, signature, delivery – tested in `test/unit/webhooks.test.ts`), `index.ts` (commands and
the event listener), `WebhooksPage.vue`.
