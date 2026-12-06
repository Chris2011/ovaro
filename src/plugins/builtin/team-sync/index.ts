import { shallowRef, watch } from 'vue';
import { API_VERSION, AppError, type Plugin, type Workspace } from '@/plugin-api';
import { createConnection, inviteCode, readInvite, type Link } from './client';
import de from './i18n/de.json';
import en from './i18n/en.json';
import TeamSyncPage from './TeamSyncPage.vue';

/** What the page shows: the link of the open workspace, the connection state and fresh invite codes. */
export const state = shallowRef<{ link?: Link; online: 'online' | 'offline' | 'off'; invites?: Record<string, string> }>({ online: 'off' });

let stopAll: (() => void) | undefined;

/**
 * Team sync (ADR-007): the open workspace works together with other devices through the team's own sync server
 * (`npm run sync-server`). Upload a workspace with the admin token, hand out the invite codes, join with one. Own
 * changes go to the server (kept while offline), changes of others come in live; where the server already had a newer
 * value, that value wins and the page says so. Nothing leaves this device until a workspace is uploaded or joined.
 */
export const teamSyncPlugin: Plugin = {
  manifest: {
    id: 'team-sync',
    name: 'team-sync.name',
    description: 'team-sync.description',
    version: '1.0.1',
    icon: 'users',
    apiVersion: API_VERSION,
    builtin: true,
    permissions: ['network', 'storage'],
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    const service = ctx.services.get('workspace');
    const ws = () => ctx.workspace.get() as Workspace;
    const key = (id = ws().id) => `link:${id}`;
    const save = (link: Link) => ctx.storage.set(key(), JSON.parse(JSON.stringify(link)));
    const call = async <T>(url: string, token: string, body?: unknown): Promise<T> => {
      let res: Response;
      try {
        res = await fetch(url, {
          method: body ? 'POST' : 'GET',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: body ? JSON.stringify(body) : undefined,
        });
      } catch {
        throw new AppError('team-sync.offline', 'The sync server is not reachable');
      }
      if (!res.ok) {
        throw new AppError(res.status === 401 ? 'team-sync.token' : 'team-sync.http', `HTTP ${res.status}`, { status: res.status });
      }
      return (await res.json()) as T;
    };

    let connection: ReturnType<typeof createConnection> | undefined;
    const sub = service.onPatches((patches) => connection?.send(patches));
    async function connect() {
      connection?.stop();
      connection = undefined;
      const link = await ctx.storage.get<Link | null>(key(), null);
      state.value = { ...state.value, link: link ?? undefined, online: link ? 'offline' : 'off' };
      if (!link) {
        return;
      }
      const id = ws().id;
      connection = createConnection(link, {
        applyRemote: (patches) => id === ws().id && service.applyRemote(patches),
        save: async (l) => {
          await ctx.storage.set(`link:${id}`, JSON.parse(JSON.stringify(l)));
          state.value = { ...state.value, link: { ...l } };
        },
        onRefused: (n) => ctx.ui.toast({ kind: 'info', text: 'team-sync.refused', params: { n } }),
        onState: (online) => (state.value = { ...state.value, online }),
      });
      connection.start(async () => {
        // too long away for the server's log: take the whole document (except who I am)
        const fresh = await call<{ doc: Record<string, unknown>; rev: number }>(`${link.url}/workspaces/${link.workspaceId}`, link.token);
        service.applyRemote(
          Object.keys(fresh.doc)
            .filter((k) => k !== 'meId' && k !== 'id')
            .map((k) => ({ path: [k], before: undefined, after: fresh.doc[k] })),
        );
        link.rev = fresh.rev;
        await save(link);
      });
    }
    const stopWatch = watch(
      () => ws().id,
      () => void connect(),
      { immediate: true },
    );
    const retry = setInterval(() => void connection?.flush(), 15_000);
    const online = () => void connection?.flush();
    window.addEventListener('online', online);

    ctx.commands.register({
      id: 'team-sync.upload',
      title: 'team-sync.commands.upload',
      palette: false,
      remote: false,
      description: 'Uploads the open workspace to a sync server (admin token) and returns an invite code per person.',
      params: { type: 'object', properties: { url: { type: 'string' }, adminToken: { type: 'string' } }, required: ['url', 'adminToken'] },
      run: async (p: { url: string; adminToken: string }) => {
        const url = p.url.trim().replace(/\/+$/, '');
        const doc = JSON.parse(JSON.stringify(ws())) as Workspace;
        const r = await call<{ workspaceId: string; rev: number; invites: Record<string, string> }>(
          `${url}/workspaces`,
          p.adminToken.trim(),
          {
            doc,
          },
        );
        const mine = r.invites[doc.meId];
        if (!mine) {
          throw new AppError('team-sync.http', 'No invite for me');
        }
        await save({ url, workspaceId: r.workspaceId, token: mine, rev: r.rev, pending: [] });
        const invites = Object.fromEntries(
          Object.entries(r.invites).map(([userId, token]) => [userId, inviteCode(url, r.workspaceId, token)]),
        );
        await connect();
        state.value = { ...state.value, invites };
        return invites;
      },
    });
    ctx.commands.register({
      id: 'team-sync.join',
      title: 'team-sync.commands.join',
      palette: false,
      remote: false,
      description: 'Joins a workspace on a sync server with an invite code: it opens here as a new workspace, as that person.',
      params: { type: 'object', properties: { code: { type: 'string' } }, required: ['code'] },
      run: async (p: { code: string }) => {
        const invite = readInvite(p.code);
        if (!invite) {
          throw new AppError('team-sync.badCode', 'This is not an invite code');
        }
        const r = await call<{ doc: Workspace; rev: number }>(`${invite.url}/workspaces/${invite.workspaceId}`, invite.token);
        const id = await service.adopt(r.doc);
        await ctx.storage.set(key(id), { ...invite, rev: r.rev, pending: [] } satisfies Link);
        await connect();
        return id;
      },
    });
    ctx.commands.register({
      id: 'team-sync.invite',
      title: 'team-sync.commands.invite',
      palette: false,
      remote: false,
      description: 'A new invite code for a person of the synced workspace (admins only).',
      params: { type: 'object', properties: { userId: { type: 'string' }, role: { type: 'string' } }, required: ['userId'] },
      run: async (p: { userId: string; role?: string }) => {
        const link = state.value.link;
        if (!link) {
          throw new AppError('team-sync.notLinked', 'This workspace is not synced');
        }
        const r = await call<{ token: string }>(`${link.url}/workspaces/${link.workspaceId}/invites`, link.token, p);
        const code = inviteCode(link.url, link.workspaceId, r.token);
        state.value = { ...state.value, invites: { ...state.value.invites, [p.userId]: code } };
        return code;
      },
    });
    ctx.commands.register({
      id: 'team-sync.leave',
      title: 'team-sync.commands.leave',
      palette: false,
      remote: false,
      description: 'Stops syncing the open workspace (it stays here as it is).',
      run: async () => {
        await ctx.storage.set(key(), null);
        await connect();
      },
    });

    ctx.ui.registerRoute({ path: '/team-sync', component: TeamSyncPage, props: { ctx, state }, meta: { hub: 'more' } });
    ctx.ui.registerNavItem({ id: 'page', hub: 'more', label: 'team-sync.name', icon: 'users', to: '/team-sync', order: 14 });
    stopAll = () => {
      connection?.stop();
      sub.dispose();
      stopWatch();
      clearInterval(retry);
      window.removeEventListener('online', online);
    };
  },
  deactivate() {
    stopAll?.();
    stopAll = undefined;
  },
};
