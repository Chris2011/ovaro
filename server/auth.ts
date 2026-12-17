/**
 * Sign-in (ADR-010): OpenID Connect – Google first, any other provider through OVARO_OIDC_* – with the authorization
 * code flow and PKCE; Ovaro keeps no passwords. A session is a random token in an HttpOnly cookie; the database keeps
 * only its SHA-256 hash. Who may sign in: an address of OVARO_ALLOWED_EMAILS (`me@x.org`, `@x.org` for a domain, `*`
 * for anyone) or a person of a workspace (that is an invitation). OVARO_DEV_LOGIN=1 adds a sign-in by e-mail address
 * alone – for development and tests only, never on a server others reach.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import type { Db } from './db.ts';
import type { Account } from './workspaces.ts';

export interface Provider {
  id: string;
  name: string;
  issuer: string;
  clientId: string;
  clientSecret: string;
}

export interface AuthConfig {
  publicUrl: string;
  providers: Provider[];
  allowed: string[];
  devLogin: boolean;
  /** With `devLogin`: who the sign-in page signs in by itself (`npm run dev:mine`). */
  devUser?: { name: string; email: string };
  /** Signs the short-lived cookie of a sign-in in progress. */
  secret: string;
}

const SESSION = 'ovaro_session';
const PENDING = 'ovaro_signin';
const SESSION_DAYS = 30;

const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const token = () => randomBytes(32).toString('base64url');
const pkce = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');

/** The providers set up in the environment. */
export function providersFromEnv(env: NodeJS.ProcessEnv): Provider[] {
  const out: Provider[] = [];
  if (env.OVARO_GOOGLE_CLIENT_ID && env.OVARO_GOOGLE_CLIENT_SECRET) {
    out.push({
      id: 'google',
      name: 'Google',
      issuer: 'https://accounts.google.com',
      clientId: env.OVARO_GOOGLE_CLIENT_ID,
      clientSecret: env.OVARO_GOOGLE_CLIENT_SECRET,
    });
  }
  if (env.OVARO_OIDC_ISSUER && env.OVARO_OIDC_CLIENT_ID && env.OVARO_OIDC_CLIENT_SECRET) {
    out.push({
      id: 'oidc',
      name: env.OVARO_OIDC_NAME ?? 'Single sign-on',
      issuer: env.OVARO_OIDC_ISSUER.replace(/\/+$/, ''),
      clientId: env.OVARO_OIDC_CLIENT_ID,
      clientSecret: env.OVARO_OIDC_CLIENT_SECRET,
    });
  }
  return out;
}

/** OVARO_DEV_USER, `Name <address>` – only together with the development sign-in. */
export function devUser(env: NodeJS.ProcessEnv): AuthConfig['devUser'] {
  const m = env.OVARO_DEV_LOGIN === '1' ? /^(.*)<(.+)>$/.exec(env.OVARO_DEV_USER ?? '') : null;
  return m ? { name: m[1]!.trim(), email: m[2]!.trim() } : undefined;
}

/** Is this address on the list (exact, by `@domain`, or `*`)? */
export function onList(list: string[], email: string): boolean {
  const e = email.trim().toLowerCase();
  return list.some((entry) => {
    const x = entry.trim().toLowerCase();
    return x === '*' || x === e || (x.startsWith('@') && e.endsWith(x));
  });
}

export function cookies(req: IncomingMessage): Record<string, string> {
  return Object.fromEntries(
    (req.headers.cookie ?? '')
      .split(';')
      .map((c) => c.trim().split('='))
      .filter(([k, v]) => k && v !== undefined)
      .map(([k, ...v]) => [k!, decodeURIComponent(v.join('='))]),
  );
}

function setCookie(res: ServerResponse, config: AuthConfig, name: string, value: string, maxAge: number, path = '/'): void {
  const secure = config.publicUrl.startsWith('https:') ? '; Secure' : '';
  const list = ([] as string[]).concat((res.getHeader('Set-Cookie') as string[] | string | undefined) ?? []);
  list.push(`${name}=${encodeURIComponent(value)}; Path=${path}; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure}`);
  res.setHeader('Set-Cookie', list);
}

const sign = (secret: string, data: string) => createHmac('sha256', secret).update(data).digest('base64url');

/** The account of a request's session, if it has a valid one. */
export async function accountOf(db: Db, req: IncomingMessage): Promise<Account | undefined> {
  const value = cookies(req)[SESSION];
  if (!value) {
    return undefined;
  }
  const { rows } = await db.query<Account>(
    `select u.id, u.email, u.name from sessions s join users u on u.id = s.user_id where s.hash = $1 and s.expires_at > now()`,
    [hash(value)],
  );
  return rows[0];
}

/** May this address sign in: on the list, or a person of some workspace? */
async function mayEnter(db: Db, config: AuthConfig, email: string): Promise<boolean> {
  if (onList(config.allowed, email)) {
    return true;
  }
  const { rows } = await db.query(`select 1 from records where collection = 'users' and lower(value->>'email') = lower($1) limit 1`, [
    email,
  ]);
  return rows.length > 0;
}

/** Finds or makes the account, starts a session and sets its cookie. */
async function signIn(
  db: Db,
  config: AuthConfig,
  res: ServerResponse,
  who: { email: string; name: string; picture?: string; provider: string; subject: string },
): Promise<void> {
  const email = who.email.trim().toLowerCase();
  const known = await db.query<{ user_id: string }>('select user_id from identities where provider = $1 and subject = $2', [
    who.provider,
    who.subject,
  ]);
  let userId = known.rows[0]?.user_id;
  if (!userId) {
    const user = await db.query<{ id: string }>(
      `insert into users (email, name, picture) values ($1, $2, $3)
       on conflict (email) do update set name = coalesce(nullif(users.name, ''), excluded.name), picture = excluded.picture
       returning id`,
      [email, who.name, who.picture ?? null],
    );
    userId = user.rows[0]!.id;
    await db.query('insert into identities (provider, subject, user_id) values ($1, $2, $3) on conflict do nothing', [
      who.provider,
      who.subject,
      userId,
    ]);
  }
  await startSession(db, config, res, userId);
}

async function startSession(db: Db, config: AuthConfig, res: ServerResponse, userId: string): Promise<void> {
  const value = token();
  await db.query(`insert into sessions (hash, user_id, expires_at) values ($1, $2, now() + interval '${SESSION_DAYS} days')`, [
    hash(value),
    userId,
  ]);
  await db.query('delete from sessions where expires_at < now()');
  setCookie(res, config, SESSION, value, SESSION_DAYS * 86400);
}

interface Discovery {
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
  issuer: string;
}
const discovered = new Map<string, Promise<{ meta: Discovery; keys: JWTVerifyGetKey }>>();
function discover(provider: Provider) {
  let found = discovered.get(provider.id);
  if (!found) {
    found = fetch(`${provider.issuer}/.well-known/openid-configuration`, { signal: AbortSignal.timeout(10_000) })
      .then((r) => {
        if (!r.ok) {
          throw new Error(`discovery failed: HTTP ${r.status}`);
        }
        return r.json() as Promise<Discovery>;
      })
      .then((meta) => ({ meta, keys: createRemoteJWKSet(new URL(meta.jwks_uri)) }));
    found.catch(() => discovered.delete(provider.id));
    discovered.set(provider.id, found);
  }
  return found;
}

const redirect = (res: ServerResponse, to: string) => {
  res.writeHead(302, { Location: to, 'Cache-Control': 'no-store' }).end();
};

/** Sign-ins of the desktop app in progress: a code the browser carries to it, good once and for a minute. */
const desktopCodes = new Map<string, { userId: string; challenge: string; until: number }>();

/**
 * The desktop app signs in through the browser (src-tauri/src/lib.rs) – Google allows no sign-in inside an app's window:
 * 1. it opens `/auth/desktop/<provider>?port=…&challenge=…` in the browser; who is not signed in there does that first,
 * 2. the browser brings a code back to that port of the same computer,
 * 3. the app's window opens `/auth/desktop/finish?code=…&verifier=…` and gets its session. The code alone is worth
 *    nothing: `challenge` is the hash of the `verifier` only the app knows.
 */
async function desktop(db: Db, config: AuthConfig, req: IncomingMessage, res: ServerResponse, url: URL, id: string | undefined) {
  if (id === 'finish') {
    const code = url.searchParams.get('code') ?? '';
    const found = desktopCodes.get(code);
    desktopCodes.delete(code);
    if (!found || found.until < Date.now() || found.challenge !== pkce(url.searchParams.get('verifier') ?? '')) {
      return redirect(res, '/login?error=state');
    }
    await startSession(db, config, res, found.userId);
    return redirect(res, '/');
  }
  const port = Number(url.searchParams.get('port'));
  const challenge = url.searchParams.get('challenge') ?? '';
  if (
    !config.providers.some((p) => p.id === id) ||
    !Number.isInteger(port) ||
    port < 1024 ||
    port > 65535 ||
    !/^[\w-]{43}$/.test(challenge)
  ) {
    return redirect(res, '/login?error=state');
  }
  const account = await accountOf(db, req);
  if (!account) {
    return redirect(res, `/auth/login/${id}?return=${encodeURIComponent(url.pathname + url.search)}`);
  }
  for (const [code, { until }] of desktopCodes) {
    if (until < Date.now()) {
      desktopCodes.delete(code);
    }
  }
  const code = token();
  desktopCodes.set(code, { userId: account.id, challenge, until: Date.now() + 60_000 });
  redirect(res, `http://127.0.0.1:${port}/?code=${code}`);
}

/** Only a path of this app as the page to return to (no open redirect). */
const safeReturn = (to: string | null) => (to && to.startsWith('/') && !to.startsWith('//') ? to : '/');

/**
 * The sign-in routes: `GET /auth/providers`, `GET /auth/login/<provider>`, `GET /auth/callback/<provider>`,
 * `GET /auth/desktop/…` (the desktop app), `POST /auth/dev-login`, `POST /auth/logout`. Returns false for other paths.
 */
export async function handleAuth(db: Db, config: AuthConfig, req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
  const [, area, action, id] = url.pathname.split('/');
  if (area !== 'auth') {
    return false;
  }
  const json = (status: number, body: unknown) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(body));
  };
  if (req.method === 'GET' && action === 'providers') {
    json(200, { providers: config.providers.map((p) => ({ id: p.id, name: p.name })), devLogin: config.devLogin, devUser: config.devUser });
    return true;
  }
  if (req.method === 'GET' && action === 'desktop') {
    await desktop(db, config, req, res, url, id);
    return true;
  }
  const provider = config.providers.find((p) => p.id === id);
  if (req.method === 'GET' && action === 'login' && provider) {
    const { meta } = await discover(provider);
    const pending = { p: provider.id, state: token(), nonce: token(), verifier: token(), ret: safeReturn(url.searchParams.get('return')) };
    const data = Buffer.from(JSON.stringify(pending)).toString('base64url');
    setCookie(res, config, PENDING, `${data}.${sign(config.secret, data)}`, 600, '/auth');
    const to = new URL(meta.authorization_endpoint);
    to.search = new URLSearchParams({
      response_type: 'code',
      client_id: provider.clientId,
      redirect_uri: `${config.publicUrl}/auth/callback/${provider.id}`,
      scope: 'openid email profile',
      state: pending.state,
      nonce: pending.nonce,
      code_challenge: pkce(pending.verifier),
      code_challenge_method: 'S256',
      prompt: 'select_account',
    }).toString();
    redirect(res, to.href);
    return true;
  }
  if (req.method === 'GET' && action === 'callback' && provider) {
    const [data = '', mac = ''] = (cookies(req)[PENDING] ?? '').split('.');
    const expected = sign(config.secret, data);
    const valid = mac.length === expected.length && timingSafeEqual(Buffer.from(mac), Buffer.from(expected));
    const pending = valid ? (JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as Record<string, string>) : undefined;
    setCookie(res, config, PENDING, '', 0, '/auth');
    if (!pending || pending.p !== provider.id || pending.state !== url.searchParams.get('state') || !url.searchParams.get('code')) {
      redirect(res, '/login?error=state');
      return true;
    }
    const { meta, keys } = await discover(provider);
    const answer = await fetch(meta.token_endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: url.searchParams.get('code')!,
        redirect_uri: `${config.publicUrl}/auth/callback/${provider.id}`,
        client_id: provider.clientId,
        client_secret: provider.clientSecret,
        code_verifier: pending.verifier!,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const tokens = (await answer.json().catch(() => ({}))) as { id_token?: string };
    if (!answer.ok || !tokens.id_token) {
      redirect(res, '/login?error=provider');
      return true;
    }
    const { payload } = await jwtVerify(tokens.id_token, keys, { issuer: meta.issuer, audience: provider.clientId });
    const email = typeof payload.email === 'string' ? payload.email : '';
    if (payload.nonce !== pending.nonce || !email || payload.email_verified === false || !payload.sub) {
      redirect(res, '/login?error=email');
      return true;
    }
    if (!(await mayEnter(db, config, email))) {
      redirect(res, '/login?error=access');
      return true;
    }
    await signIn(db, config, res, {
      email,
      name: typeof payload.name === 'string' ? payload.name : email.split('@')[0]!,
      picture: typeof payload.picture === 'string' ? payload.picture : undefined,
      provider: provider.id,
      subject: payload.sub,
    });
    redirect(res, pending.ret ?? '/');
    return true;
  }
  if (req.method === 'POST' && action === 'dev-login' && config.devLogin) {
    let raw = '';
    for await (const chunk of req) {
      raw += String(chunk);
      if (raw.length > 4096) {
        break;
      }
    }
    const p = JSON.parse(raw || '{}') as { email?: string; name?: string };
    const email = String(p.email ?? '').trim();
    if (!/^[^@\s]+@[^@\s]+$/.test(email)) {
      json(400, { error: 'an e-mail address is needed' });
      return true;
    }
    await signIn(db, config, res, { email, name: p.name?.trim() || email.split('@')[0]!, provider: 'dev', subject: email.toLowerCase() });
    json(200, { ok: true });
    return true;
  }
  if (req.method === 'POST' && action === 'logout') {
    const value = cookies(req)[SESSION];
    if (value) {
      await db.query('delete from sessions where hash = $1', [hash(value)]);
    }
    setCookie(res, config, SESSION, '', 0);
    json(200, { ok: true });
    return true;
  }
  json(404, { error: 'not found' });
  return true;
}
