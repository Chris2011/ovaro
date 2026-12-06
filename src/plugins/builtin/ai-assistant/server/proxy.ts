import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import type { Plugin } from 'vite';
import { checkRequest } from '../../../../shared/requestGuard';

/** Request headers that stay here: the browser's own, the target, and cookies of this app. */
const DROPPED = new Set(['host', 'origin', 'referer', 'connection', 'content-length', 'cookie', 'x-ai-target']);
/** Answer headers the dev server sets itself. */
const DROPPED_ANSWER = new Set(['content-encoding', 'content-length', 'transfer-encoding', 'set-cookie']);

/**
 * The AI proxy (development only): forwards a request of the AI assistant to the local AI server named in
 * `x-ai-target`, for servers that send no CORS headers (LM Studio without CORS, own servers). Ollama's streams
 * (application/x-ndjson) go out as server-sent events, since web filters such as Sophos hold the former back until
 * they are complete. Only this computer and the app itself may use it (requestGuard).
 */
export function aiProxy(): Plugin {
  return {
    name: 'ovaro-ai-proxy',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__ai_proxy', (req, res) => {
        void (async () => {
          const target = String(req.headers['x-ai-target'] ?? '');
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
          // a page opened directly (no fetch from the app) may not use it either
          if (!/^https?:\/\//i.test(target) || !verdict.ok || req.headers['sec-fetch-site'] === 'none') {
            res.statusCode = 400;
            res.end('invalid proxy request');
            return;
          }
          const headers: Record<string, string> = {};
          for (const [name, value] of Object.entries(req.headers)) {
            if (typeof value === 'string' && !DROPPED.has(name) && !name.startsWith('sec-')) {
              headers[name] = value;
            }
          }
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(chunk as Buffer);
          }
          // cancelling in the app cancels the upstream request too (otherwise Ollama keeps downloading)
          const abort = new AbortController();
          res.on('close', () => abort.abort());
          const upstream = await fetch(target, {
            method: req.method,
            headers,
            signal: abort.signal,
            body: ['GET', 'HEAD'].includes(req.method ?? 'GET') ? undefined : Buffer.concat(chunks),
          });
          res.statusCode = upstream.status;
          upstream.headers.forEach((value, name) => !DROPPED_ANSWER.has(name) && res.setHeader(name, value));
          if (!upstream.body) {
            res.end();
            return;
          }
          if (!/x-ndjson/i.test(upstream.headers.get('content-type') ?? '')) {
            Readable.fromWeb(upstream.body as WebReadableStream).pipe(res);
            return;
          }
          res.setHeader('content-type', 'text/event-stream');
          res.setHeader('cache-control', 'no-cache, no-transform');
          res.flushHeaders();
          const decoder = new TextDecoder();
          let rest = '';
          for await (const chunk of upstream.body as unknown as AsyncIterable<Uint8Array>) {
            const lines = (rest + decoder.decode(chunk, { stream: true })).split('\n');
            rest = lines.pop() ?? '';
            for (const line of lines.filter((l) => l.trim())) {
              res.write(`data: ${line}\n\n`);
            }
          }
          if (rest.trim()) {
            res.write(`data: ${rest}\n\n`);
          }
          res.end();
        })().catch((error: unknown) => {
          if (!res.headersSent) {
            res.statusCode = 502;
          }
          res.end(`proxy error: ${error instanceof Error ? error.message : String(error)}`);
        });
      });
    },
  };
}
