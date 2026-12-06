import { shallowRef, watch } from 'vue';
import { AppError, newId, type Plugin, type PluginContext, type Workspace } from '@/plugin-api';
import de from './i18n/de.json';
import en from './i18n/en.json';
import { createNameWait, deliver, listens, payload, validUrl, type Delivery, type Webhook } from './webhooks';
import pkg from '../package.json';

/** What the page shows: the webhooks of the open workspace on this device and the latest calls (newest first). */
export const state = shallowRef<{ hooks: Webhook[]; deliveries: Delivery[] }>({ hooks: [], deliveries: [] });

/** How many calls the page keeps (this session only). */
const KEPT = 50;
let stop: (() => void) | undefined;

/**
 * Webhooks (MASTERPLAN 7.20): Ovaro calls web addresses when something happens in the workspace – a task created or
 * completed, a comment, a status update … – e.g. for an automation service or a team's own server. The webhooks live
 * on this device only (plugin storage, per workspace), never in the shared workspace, so team sync does not hand out
 * their addresses and secrets. Their commands are not offered to the AI assistant or the remote API (`remote: false`):
 * nothing but the user's own click sets up where the workspace's events go.
 */
export const webhooksPlugin: Plugin = {
  manifest: {
    id: 'webhooks',
    name: 'webhooks.name',
    description: 'webhooks.description',
    version: pkg.version,
    icon: pkg.ovaro.icon,
    apiVersion: pkg.ovaro.apiVersion,
    package: 'developer',
    permissions: ['network', 'storage'],
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    const hooks = createHooks(ctx);
    const stopWatch = watch(
      () => (ctx.workspace.get() as Workspace).id,
      () => void hooks.load(),
      { immediate: true },
    );
    ctx.ui.registerRoute({ path: '/webhooks', component: () => import('./WebhooksPage.vue'), props: { ctx, state } });
    ctx.ui.registerNavItem({ id: 'page', hub: 'more', label: 'webhooks.name', icon: 'send', to: '/webhooks', order: 85 });
    const ws = () => ctx.workspace.get() as Workspace;
    const names = createNameWait(
      (event) => {
        const at = new Date().toISOString();
        const body = JSON.stringify(payload(ws(), event, at));
        for (const hook of state.value.hooks.filter((h) => listens(h, event.type))) {
          void hooks.send(hook, event.type, body, at);
        }
      },
      (taskId) => ws().tasks[taskId]?.name,
    );
    ctx.workspace.on((event) => names.handle(event));
    stop = () => {
      stopWatch();
      names.stop();
    };
  },
  deactivate() {
    stop?.();
    stop = undefined;
  },
};

function createHooks(ctx: PluginContext) {
  const key = () => `hooks:${(ctx.workspace.get() as Workspace).id}`;
  const load = async () => {
    state.value = { ...state.value, hooks: await ctx.storage.get<Webhook[]>(key(), []) };
  };
  const save = async (hooks: Webhook[]) => {
    await ctx.storage.set(key(), JSON.parse(JSON.stringify(hooks)));
    state.value = { ...state.value, hooks };
  };
  const find = (id: string) => {
    const hook = state.value.hooks.find((h) => h.id === id);
    if (!hook) {
      throw new AppError('webhooks.notFound', 'There is no such webhook');
    }
    return hook;
  };
  const send = async (hook: Webhook, event: string, body: string, at: string) => {
    const delivery = await deliver((url, init) => fetch(url, init), hook, event, body, at);
    state.value = { ...state.value, deliveries: [delivery, ...state.value.deliveries].slice(0, KEPT) };
    return delivery;
  };
  const checkUrl = (url: string) => {
    if (!validUrl(url)) {
      throw new AppError('webhooks.url', 'Only https addresses (http only to this computer)', { url });
    }
  };

  // device settings, not workspace changes: no undo steps; never for the AI or the remote API (see above)
  ctx.commands.register({
    id: 'webhooks.add',
    title: 'webhooks.commands.add',
    palette: false,
    remote: false,
    description: 'Adds a webhook on this device: url (https), the events it gets (or "*" for all) and an optional secret.',
    params: {
      type: 'object',
      properties: { url: { type: 'string' }, events: { type: 'array', items: { type: 'string' } }, secret: { type: 'string' } },
      required: ['url', 'events'],
    },
    run: async (p: { url: string; events: string[]; secret?: string }) => {
      const url = p.url.trim();
      checkUrl(url);
      if (!p.events.length) {
        throw new AppError('webhooks.noEvents', 'Choose at least one event');
      }
      const hook: Webhook = { id: newId(), url, events: [...p.events], secret: (p.secret ?? '').trim(), active: true };
      await save([...state.value.hooks, hook]);
      return hook.id;
    },
  });
  ctx.commands.register({
    id: 'webhooks.setActive',
    title: 'webhooks.commands.setActive',
    palette: false,
    remote: false,
    description: 'Turns a webhook on or off.',
    params: { type: 'object', properties: { id: { type: 'string' }, active: { type: 'boolean' } }, required: ['id', 'active'] },
    run: async (p: { id: string; active: boolean }) => {
      find(p.id);
      await save(state.value.hooks.map((h) => (h.id === p.id ? { ...h, active: p.active } : h)));
    },
  });
  ctx.commands.register({
    id: 'webhooks.remove',
    title: 'webhooks.commands.remove',
    palette: false,
    remote: false,
    description: 'Removes a webhook from this device.',
    params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
    run: async (p: { id: string }) => {
      find(p.id);
      await save(state.value.hooks.filter((h) => h.id !== p.id));
    },
  });
  ctx.commands.register({
    id: 'webhooks.test',
    title: 'webhooks.commands.test',
    palette: false,
    remote: false,
    description: 'Sends a test call ("ping") to a webhook and returns how it went.',
    params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
    run: async (p: { id: string }) => {
      const hook = find(p.id);
      const at = new Date().toISOString();
      const ws = ctx.workspace.get() as Workspace;
      const delivery = await send(hook, 'ping', JSON.stringify({ event: 'ping', at, workspace: { id: ws.id, name: ws.name } }), at);
      ctx.ui.toast(
        delivery.status && delivery.status < 300
          ? { kind: 'success', text: 'webhooks.testOk', params: { status: delivery.status } }
          : { kind: 'error', text: 'webhooks.testFailed', params: { why: delivery.status ?? delivery.error ?? '' } },
      );
      return delivery;
    },
  });
  return { load, send };
}

export default webhooksPlugin;
