# Remote control – REST API and MCP

While Ovaro runs with the dev server (`npm run dev`), programs and AI agents on your computer use it through its
**commands** – the same ones the buttons, the command bar and the AI assistant use. Every change is undoable with
<kbd>Ctrl</kbd>+<kbd>Z</kbd> like any other.

1. `npm run dev` and open Ovaro in a tab.
2. **More › Plugins**: turn on **Remote control** (it is off by default). Its panel (`/remote-api`) says whether this
   tab receives the requests and lists every request it ran. The tab that said hello last receives them.

| Endpoint                                             | What it does                                                      |
| ---------------------------------------------------- | ----------------------------------------------------------------- |
| `GET  /api/health`                                   | the bridge is up, and whether a tab is connected                  |
| `GET  /api/commands`                                 | the commands of the open app, with their parameters (JSON Schema) |
| `POST /api/commands/<id>`                            | run a command; the JSON body is its parameters                    |
| `GET  /api/workspace`, `/api/projects`, `/api/brief` | readable resources                                                |
| `GET  /api/openapi.json`                             | the OpenAPI 3.1 description, built from the commands              |
| `GET  /api/docs`                                     | Swagger UI with "Try it out"                                      |
| `POST /mcp`                                          | the MCP server (JSON-RPC over HTTP) for AI agents                 |

```bash
curl http://localhost:5173/api/commands
curl -X POST http://localhost:5173/api/commands/task.create -H 'Content-Type: application/json' \
  -d '{"name": "Call the printer"}'
```

## MCP for AI agents

Clients that speak MCP over HTTP use `http://localhost:5173/mcp`, e.g. Claude Code:

```bash
claude mcp add --transport http ovaro http://localhost:5173/mcp
```

Clients that only speak stdio start `node src/plugins/builtin/remote-api/server/mcpStdio.mjs` (`OVARO_URL` sets
another dev server address). Every command with a description is one tool (`task_create` for `task.create`).

## Safety

Only this computer may call – unless a request brings the token: set `OVARO_REMOTE_TOKEN` before `npm run dev`, and
send `Authorization: Bearer <token>` (`mcpStdio.mjs` takes the same variable). The Host header must name this
computer, and a browser may call only from Ovaro itself. Commands that touch accounts and tokens (connectors, team
sync) are not offered remotely. The production build has no remote control.

More: [Remote control](../../src/plugins/builtin/remote-api/README.md).
