import * as vue from 'vue';
import * as i18n from 'vue-i18n';
import * as router from 'vue-router';
import * as api from '@/plugin-api';
import type { CommandRegistry } from '@/commands/registry';
import { AppError } from '@/shared/errors';
import { tr } from '@/shared/i18n/i18n';
import type { Backend } from '@/backend/backend';
import * as ui from '@/shared/ui';
import { toast } from '@/toast/toasts';
import { API_VERSION, type PluginContext } from './context';
import type { Plugin, PluginHost } from './host';
import { MERGED_INTO, mergedInto, moveStorage } from './mergedPlugins';
import { mismatch, packageUrls, parseManifest, unchanged, type Expected, type PackageManifest } from './pluginPackage';

/** Where installed plugin code is kept: the host's own key space of the plugin data (per account, on the server). */
const STORE = '__host__';
const PREFIX = 'external:';

export interface StoredPlugin {
  code: string;
  /** Where it came from (URL or file name), shown on the plugins page. */
  source: string;
  installedAt: string;
}

/** An entry of a plugin catalog (`public/plugins/catalog.json` or a URL the user adds). */
export interface CatalogEntry {
  id: string;
  name: string;
  description: string;
  author: string;
  version: string;
  url: string;
  homepage?: string;
  /** Its icon, a name of the app's icons (`OvIcon`). */
  icon?: string;
}

/**
 * What installed plugins use at runtime: Vue (the app's instance, so reactivity is shared), vue-i18n and vue-router
 * (the app's, so `useI18n` and `useRoute` find its instances), the Ov* UI library, the plugin API and its version. Plugin packages (`plugins/<id>/`, built by `scripts/build-plugins.mjs`) import them as
 * usual and get these; a plain ES module reads `globalThis.Ovaro` itself.
 */
export function exposeRuntime(): void {
  (globalThis as unknown as { Ovaro: unknown }).Ovaro = { vue, i18n, router, ui, api, apiVersion: API_VERSION };
}

/** Evaluates plugin source as an ES module and checks its default export. */
export async function evaluatePlugin(code: string): Promise<Plugin<PluginContext>> {
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  try {
    const module = (await import(/* @vite-ignore */ url)) as { default?: unknown; plugin?: unknown };
    const plugin = (module.default ?? module.plugin) as Plugin<PluginContext> | undefined;
    if (!plugin || typeof plugin !== 'object' || typeof plugin.activate !== 'function' || !plugin.manifest?.id) {
      throw new AppError('plugin.invalidPackage', 'No default export with manifest and activate', {
        detail: 'default export with manifest and activate() missing',
      });
    }
    return { ...plugin, manifest: { ...plugin.manifest, builtin: false } };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    const detail = error instanceof Error ? error.message : String(error);
    throw new AppError('plugin.invalidPackage', detail, { detail });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Installed plugins, loading at start, install from a URL or file, uninstall – and the commands for it. */
export async function startExternalPlugins(backend: Backend, host: PluginHost<PluginContext>, commands: CommandRegistry): Promise<void> {
  exposeRuntime();
  const rows = Object.entries(await backend.pluginData.all(STORE))
    .filter(([key]) => key.startsWith(PREFIX))
    .map(([key, value]) => ({ key, value }));
  const installed = new Set(rows.map((r) => r.key.slice(PREFIX.length)));
  for (const row of rows) {
    // an old package whose plugin is part of an installed one now (ADR-009): the installed one has it
    const holder = MERGED_INTO[row.key.slice(PREFIX.length)];
    if (holder && installed.has(holder)) {
      await backend.pluginData.delete(STORE, row.key);
      continue;
    }
    try {
      host.register(await evaluatePlugin((row.value as StoredPlugin).code));
    } catch (error) {
      console.error('[ovaro] installed plugin could not load', row.key, error);
    }
  }

  const install = async (code: string, source: string, declared?: PackageManifest): Promise<string> => {
    const plugin = await evaluatePlugin(code);
    const differs = declared && mismatch(declared, plugin.manifest);
    if (differs) {
      throw new AppError('plugin.mismatch', `manifest.json and code differ: ${differs}`, { detail: differs });
    }
    const id = plugin.manifest.id;
    if (host.get(id)?.manifest.builtin) {
      throw new AppError('plugin.duplicate', `Plugin "${id}" is already registered`, { id });
    }
    await host.unregister(id);
    // the old packages this one holds now (ADR-009) go; their stored values move to it
    for (const merged of mergedInto(id)) {
      await host.unregister(merged);
      await backend.pluginData.delete(STORE, `${PREFIX}${merged}`);
      await moveStorage(backend, merged, id);
    }
    // stored first: the page may go right after it says "Installed"
    await backend.pluginData.set(STORE, `${PREFIX}${id}`, {
      code,
      source,
      installedAt: new Date().toISOString(),
    } satisfies StoredPlugin);
    host.register(plugin);
    await host.activate(id);
    toast({ kind: 'success', text: 'plugins.installed', params: { name: tr(plugin.manifest.name) } });
    return id;
  };

  const fetchOk = async (url: string) => {
    if (!/^(https?:\/\/|\/)/.test(url)) {
      throw new AppError('plugin.invalidUrl', 'Only http(s) URLs or paths of this app', { url });
    }
    const response = await fetch(url);
    if (!response.ok) {
      throw new AppError('plugin.downloadFailed', `HTTP ${response.status}`, { url });
    }
    return response;
  };
  /** A plugin folder's manifest.json – none for a single .js module. No code of the plugin runs here. */
  const inspect = async (url: string) => {
    const where = packageUrls(String(url ?? ''), location.href);
    if ('module' in where) {
      return { module: where.module };
    }
    const raw = (await (await fetchOk(where.manifest)).json().catch(() => undefined)) as unknown;
    return { module: '', ...parseManifest(raw, where.manifest) };
  };

  commands.register({
    id: 'plugins.inspect',
    title: 'commands.pluginsInstall',
    palette: false,
    remote: false,
    readOnly: true,
    description:
      'Reads what a plugin says about itself before it is installed: its manifest.json (name, version, author, permissions). A single .js module declares nothing ahead.',
    params: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] },
    run: async (p: { url: string }): Promise<{ declared?: PackageManifest }> => {
      const found = await inspect(p.url);
      return 'id' in found ? { declared: found } : {};
    },
  });
  commands.register({
    id: 'plugins.install',
    title: 'commands.pluginsInstall',
    palette: false,
    remote: false,
    description:
      'Installs a plugin from its folder (manifest.json and its module) or from the URL of a single ES module (plugin.js). expect: what the user saw (id, version, permissions) – the install stops if the manifest changed since.',
    params: {
      type: 'object',
      properties: {
        url: { type: 'string' },
        expect: {
          type: 'object',
          properties: { id: { type: 'string' }, version: { type: 'string' }, permissions: { type: 'array', items: { type: 'string' } } },
        },
      },
      required: ['url'],
    },
    run: async (p: { url: string; expect?: Expected }) => {
      const found = await inspect(p.url);
      if (!('id' in found)) {
        return install(await (await fetchOk(found.module)).text(), p.url);
      }
      if (p.expect && !unchanged(p.expect, found)) {
        throw new AppError('plugin.changed', 'manifest.json changed since it was shown');
      }
      return install(await (await fetchOk(found.moduleUrl)).text(), p.url, found);
    },
  });
  // the Plugins page picks the file and asks first; a file declares nothing ahead of its code
  commands.register({
    id: 'plugins.installFile',
    title: 'commands.pluginsInstallFile',
    palette: false,
    remote: false,
    description: 'Installs a plugin from a .js file on this computer (the Plugins page picks it and asks first).',
    run: async (p: { file: File }) => install(await p.file.text(), p.file.name),
  });
  commands.register({
    id: 'plugins.uninstall',
    title: 'commands.pluginsUninstall',
    palette: false,
    remote: false,
    description: 'Removes an installed (non-core) plugin; its stored data stays.',
    params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
    run: async (p: { id: string }) => {
      if (host.get(p.id)?.manifest.builtin !== false) {
        throw new AppError('plugin.notFound', 'Plugin not found', { id: String(p.id) });
      }
      await host.unregister(p.id);
      await backend.pluginData.delete(STORE, `${PREFIX}${p.id}`);
    },
  });
}

/** The official catalog and any extra catalog URL (each a JSON array of `CatalogEntry`). */
export async function loadCatalog(url: string): Promise<CatalogEntry[]> {
  const response = await fetch(url);
  if (!response.ok) {
    return [];
  }
  const data = (await response.json()) as unknown;
  // an entry's url may be relative to the catalog, so the app works under a sub path (GitHub Pages) too
  const base = new URL(url, location.href);
  return Array.isArray(data)
    ? (data as CatalogEntry[])
        .filter((e) => e && typeof e.id === 'string' && typeof e.url === 'string')
        .map((e) => ({ ...e, url: new URL(e.url, base).href }))
    : [];
}
