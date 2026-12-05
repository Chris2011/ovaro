#!/usr/bin/env node
/**
 * MCP over stdio, for clients that cannot talk HTTP: passes every JSON-RPC line from stdin to the dev server's `/mcp`
 * and writes the answers to stdout. The dev server (`npm run dev`) and one open Ovaro tab must be running.
 *
 *   node src/plugins/builtin/remote-api/server/mcpStdio.mjs                 (dev server at http://localhost:5173)
 *   OVARO_URL=http://localhost:5174 node src/plugins/builtin/remote-api/server/mcpStdio.mjs
 *
 * From another computer set OVARO_REMOTE_TOKEN as well – it is sent as the bearer token.
 */
import { createInterface } from 'node:readline';

const endpoint = `${(process.env.OVARO_URL ?? 'http://localhost:5173').replace(/\/$/, '')}/mcp`;
const token = process.env.OVARO_REMOTE_TOKEN;
const write = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);

async function forward(line) {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    write({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    return;
  }
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(message),
    });
    if (response.status !== 202) {
      write(await response.json());
    }
  } catch (error) {
    // notifications get no answer
    if (message?.id !== undefined) {
      const reason = error?.cause?.code ?? error?.message ?? error;
      write({
        jsonrpc: '2.0',
        id: message.id,
        error: { code: -32000, message: `Ovaro dev server not reachable at ${endpoint} – start it with "npm run dev" (${reason})` },
      });
    }
  }
}

createInterface({ input: process.stdin }).on('line', (line) => line.trim() && void forward(line));
