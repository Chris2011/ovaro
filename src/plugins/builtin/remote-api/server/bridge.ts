import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { Plugin, WebSocketClient } from 'vite';
import { EVENTS, LIST, type BridgeRequest, type BridgeResponse, type CommandInfo } from '../protocol';
import { createMcp } from './mcp';
import { openApi, RESOURCES } from './openapi';
import { checkRequest } from '../../../../shared/requestGuard';

/** The app's version, for the API description. */
const VERSION: string = JSON.parse(readFileSync(new URL('../../../../../package.json', import.meta.url), 'utf8')).version;
/** Swagger UI's files (package swagger-ui-dist); only these are served. */
const SWAGGER = dirname(createRequire(import.meta.url).resolve('swagger-ui-dist/package.json'));
const DOCS_ASSETS: Record<string, string> = {
  'swagger-ui.css': 'text/css; charset=utf-8',
  'swagger-ui-bundle.js': 'text/javascript; charset=utf-8',
  'swagger-ui-standalone-preset.js': 'text/javascript; charset=utf-8',
};

/** How long a request may wait for the tab, and how big a request body may be. */
const TIMEOUT_MS = 15_000;
const MAX_BODY = 1024 * 1024;
/** JSON-RPC messages in one MCP batch. */
const MAX_BATCH = 64;
/** Error codes of the app (AppError) as HTTP status. */
const STATUS: Record<string, number> = { 'command.unknown': 404, 'command.disabled': 409 };

/**
 * The bridge of the remote API (MASTERPLAN 7.10): the browser cannot listen on a port, so the dev server takes the
 * requests under `/api` and hands them over its WebSocket to the Ovaro tab that said hello last ("use this tab");
 * the tab runs the command and answers. Every request passes `checkRequest` first. Dev server only (`apply: 'serve'`).
 *
 *   GET  /api/health          the bridge is up, and whether a tab is connected
 *   GET  /api/commands        the commands of the open app
 *   POST /api/commands/<id>   run a command; the JSON body is its parameters
 *   GET  /api/workspace, /api/projects, /api/brief   readable resources (answered by commands, see RESOURCES)
 *   GET  /api/openapi.json    the OpenAPI 3.1 description, built from the commands
 *   GET  /api/docs            Swagger UI on that description, with "Try it out"
 *   POST /mcp                 the MCP server (JSON-RPC, Streamable HTTP without event stream), see mcp.ts
 */
export function remoteBridge(): Plugin {
  return {
    name: 'ovaro-remote-bridge',
    apply: 'serve',
    configureServer(server) {
      let tab: WebSocketClient | undefined;
      const waiting = new Map<string, (response: BridgeResponse) => void>();
      const watched = new WeakSet<WebSocketClient>();
      server.ws.on(EVENTS.hello, (_data, client) => {
        // the tab that said hello last receives the requests; the one before is told it no longer does
        if (tab && tab !== client) {
          tab.send(EVENTS.active, { active: false });
        }
        tab = client;
        client.send(EVENTS.active, { active: true });
        // a closed tab (reloaded, navigated away) is forgotten at once: requests then say "no tab" instead of waiting
        if (!watched.has(client)) {
          watched.add(client);
          client.socket.once('close', () => tab === client && (tab = undefined));
        }
      });
      server.ws.on(EVENTS.response, (response: BridgeResponse) => waiting.get(response.id)?.(response));

      /** Hands a request to the tab and waits for its answer. */
      const ask = (command: string, params?: unknown, caller?: string) =>
        new Promise<BridgeResponse | 'no-tab' | 'timeout'>((resolve) => {
          if (!tab) {
            resolve('no-tab');
            return;
          }
          const request: BridgeRequest = { id: randomUUID(), command, params, caller };
          const timer = setTimeout(() => {
            waiting.delete(request.id);
            resolve('timeout');
          }, TIMEOUT_MS);
          waiting.set(request.id, (response) => {
            clearTimeout(timer);
            waiting.delete(request.id);
            resolve(response);
          });
          tab.send(EVENTS.request, request);
        });

      server.middlewares.use('/api', (req, res, next) => {
        // the rest of /api belongs to the Ovaro server (the dev server passes it on, see vite.config.ts)
        if (!isBridgePath((req.url ?? '/').split('?')[0]!)) {
          next();
          return;
        }
        void handle(req, res).catch((error: unknown) => send(res, 500, { error: { code: 'remote.failed', message: String(error) } }));
      });
      server.middlewares.use('/mcp', (req, res) => {
        void handleMcp(req, res).catch((error: unknown) =>
          send(res, 500, { jsonrpc: '2.0', id: null, error: { code: -32603, message: String(error) } }),
        );
      });

      /** The paths of the remote API under /api. */
      const isBridgePath = (path: string) =>
        ['/health', '/openapi.json', '/docs', '/docs/', '/commands'].includes(path) ||
        path in RESOURCES ||
        /^\/docs\/[\w.-]+$/.test(path) ||
        /^\/commands\/[\w.-]+$/.test(path);

      async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
        if (refused(req, res)) {
          return;
        }
        const path = (req.url ?? '/').split('?')[0]!;
        const caller = req.headers['user-agent'] ?? 'unknown';
        if (req.method === 'GET' && path === '/health') {
          send(res, 200, { ok: true, tab: !!tab });
          return;
        }
        if (req.method === 'GET' && path === '/openapi.json') {
          const listed = await ask(LIST, undefined, caller);
          const commands = typeof listed === 'object' && listed.ok ? (listed.value as CommandInfo[]) : [];
          send(res, 200, openApi(commands, `http://${req.headers.host}`, VERSION));
          return;
        }
        if (req.method === 'GET' && (path === '/docs' || path === '/docs/')) {
          sendDocs(res);
          return;
        }
        const asset = req.method === 'GET' && /^\/docs\/([\w.-]+)$/.exec(path);
        if (asset && DOCS_ASSETS[asset[1]!]) {
          res.setHeader('Content-Type', DOCS_ASSETS[asset[1]!]!);
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.end(readFileSync(join(SWAGGER, asset[1]!)));
          return;
        }
        const resource = req.method === 'GET' ? RESOURCES[path] : undefined;
        if (resource) {
          answer(res, await ask(resource.command, undefined, caller));
          return;
        }
        const run = req.method === 'POST' && /^\/commands\/([\w.-]+)$/.exec(path);
        if ((req.method === 'GET' && path === '/commands') || run) {
          const params = run ? await body(req) : undefined;
          if (params === TOO_BIG || params === BAD_JSON) {
            send(res, params === TOO_BIG ? 413 : 400, { error: { code: 'remote.badRequest', message: String(params) } });
            return;
          }
          answer(res, await ask(run ? run[1]! : LIST, params, caller));
          return;
        }
        send(res, 404, { error: { code: 'remote.notFound', message: `No endpoint ${req.method} /api${path}` } });
      }

      /** MCP: POST one JSON-RPC message or a batch; notifications alone get 202 without a body. */
      async function handleMcp(req: IncomingMessage, res: ServerResponse): Promise<void> {
        if (refused(req, res)) {
          return;
        }
        if (req.method !== 'POST') {
          res.setHeader('Allow', 'POST');
          send(res, 405, { error: { code: 'remote.badRequest', message: 'POST JSON-RPC messages to /mcp' } });
          return;
        }
        const message = await body(req);
        const messages = Array.isArray(message) ? message : [message];
        if (message === TOO_BIG || message === BAD_JSON || message === undefined || messages.length > MAX_BATCH) {
          send(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: String(message ?? 'Empty request') } });
          return;
        }
        const caller = `mcp ${req.headers['user-agent'] ?? ''}`;
        const mcp = createMcp((command, params) => ask(command, params, caller));
        const answers = (await Promise.all(messages.map((m) => mcp.handle(m)))).filter(Boolean);
        if (!answers.length) {
          res.statusCode = 202;
          res.end();
          return;
        }
        send(res, 200, Array.isArray(message) ? answers : answers[0]);
      }
    },
  };
}

/** Checks who asks (security.ts); answers a refusal itself. */
function refused(req: IncomingMessage, res: ServerResponse): boolean {
  const verdict = checkRequest(
    {
      host: req.headers.host,
      origin: req.headers.origin,
      remoteAddress: req.socket.remoteAddress,
      authorization: req.headers.authorization,
    },
    process.env.OVARO_REMOTE_TOKEN,
    process.env.OVARO_REMOTE_TRUST_NETWORK === '1',
  );
  if (!verdict.ok) {
    send(res, verdict.status, { error: { code: 'remote.refused', message: verdict.reason } });
  }
  return !verdict.ok;
}

function answer(res: ServerResponse, response: BridgeResponse | 'no-tab' | 'timeout'): void {
  if (response === 'no-tab') {
    send(res, 503, { error: { code: 'remote.noTab', message: 'No Ovaro tab is open – open the app in a browser.' } });
  } else if (response === 'timeout') {
    send(res, 504, { error: { code: 'remote.timeout', message: 'The Ovaro tab did not answer in time.' } });
  } else if (response.ok) {
    send(res, 200, { value: response.value ?? null });
  } else {
    send(res, STATUS[response.error.code] ?? 400, { error: response.error });
  }
}

const TOO_BIG = 'Request body too large';
const BAD_JSON = 'Request body is not JSON';
/** The JSON body of a request (empty: no parameters). */
function body(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve) => {
    let text = '';
    req.on('data', (chunk: Buffer) => {
      text += chunk;
      if (text.length > MAX_BODY) {
        resolve(TOO_BIG);
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(text.trim() ? JSON.parse(text) : undefined);
      } catch {
        resolve(BAD_JSON);
      }
    });
  });
}

/** A JSON answer; never cached, never sniffed. */
function send(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(payload));
}

/** Swagger UI on the API's own description; never inside a frame (clickjacking). */
function sendDocs(res: ServerResponse): void {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
  res.setHeader('Cache-Control', 'no-store');
  res.end(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Ovaro remote API</title>
    <link rel="stylesheet" href="/api/docs/swagger-ui.css" />
    <!-- Swagger UI follows a dark system only halfway (dark page, dark text): always light -->
    <meta name="color-scheme" content="light" />
    <style>
      html { color-scheme: light; }
      body { margin: 0; background: white; }
    </style>
  </head>
  <body>
    <div id="swagger"></div>
    <script src="/api/docs/swagger-ui-bundle.js"></script>
    <script src="/api/docs/swagger-ui-standalone-preset.js"></script>
    <script>
      window.ui = SwaggerUIBundle({ url: '/api/openapi.json', dom_id: '#swagger', deepLinking: true, presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset], layout: 'BaseLayout' });
    </script>
  </body>
</html>`);
}
