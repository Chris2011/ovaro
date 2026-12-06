/**
 * Who may use the dev server's own endpoints – the remote API (`/api`, `/mcp`) and the AI proxy (`/__ai_proxy`)
 * (MASTERPLAN 7.10, binding): only this computer – unless a request brings the token.
 * - from another computer (a phone in the same network with `npm run dev:lan`) only with `Authorization: Bearer <token>`
 *   (environment variable OVARO_REMOTE_TOKEN; without it, never),
 * - the Host header must name this computer, so a web page cannot reach the API through a DNS name pointing here
 *   (DNS rebinding),
 * - a browser may call only from the app's own origin – not another page, not another port of this computer.
 * Programs without a browser (curl, MCP clients, agents) send no Origin and pass on this computer.
 */
export interface RemoteRequest {
  host?: string;
  origin?: string;
  /** The address the connection comes from. */
  remoteAddress?: string;
  authorization?: string;
}

export type Verdict = { ok: true } | { ok: false; status: 401 | 403; reason: string };

const LOCAL_NAMES = new Set(['localhost', '127.0.0.1', '[::1]']);
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
/** "localhost:5173" → "localhost", "[::1]:5173" → "[::1]". */
const hostname = (host: string) => (host.startsWith('[') ? host.slice(0, host.indexOf(']') + 1) : host.split(':')[0]!).toLowerCase();

/**
 * `trustNetwork` (OVARO_REMOTE_TRUST_NETWORK=1) is for a container: its connections come from the container network,
 * not from 127.0.0.1 – safe only while its port is published on the host's 127.0.0.1 (compose.yaml does so).
 */
export function checkRequest(request: RemoteRequest, token?: string, trustNetwork = false): Verdict {
  const withToken = !!token && request.authorization === `Bearer ${token}`;
  if (!withToken) {
    if (!trustNetwork && !LOOPBACK.has(request.remoteAddress ?? '')) {
      return { ok: false, status: 401, reason: 'Requests from another computer need the token (OVARO_REMOTE_TOKEN).' };
    }
    if (!request.host || !LOCAL_NAMES.has(hostname(request.host))) {
      return { ok: false, status: 403, reason: 'The Host header does not name this computer.' };
    }
  }
  if (request.origin && request.origin !== `http://${request.host}` && request.origin !== `https://${request.host}`) {
    return { ok: false, status: 403, reason: 'Browsers may call the API only from Ovaro itself.' };
  }
  return { ok: true };
}
