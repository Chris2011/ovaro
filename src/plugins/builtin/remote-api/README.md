# Remote control

While Ovaro runs with the dev server (`npm run dev`), programs and AI agents on this computer use it through its
commands: REST under `/api` (Swagger UI at `/api/docs`, OpenAPI at `/api/openapi.json`) and MCP at `/mcp` (or over
stdio with `server/mcpStdio.mjs`). Every change is undoable. Off by default – turn it on under **More › Plugins**;
its panel shows whether this tab receives the requests and what they did.

Only this computer may call, unless a request brings the token (`OVARO_REMOTE_TOKEN`); see
[Remote control](../../../../docs/wiki/remote-api.md). Code: `server/bridge.ts` (the dev server side), `index.ts`
(the tab side), `server/mcp.ts`, `server/openapi.ts`.
