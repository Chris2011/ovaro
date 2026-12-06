import { AppError } from '@/shared/errors';
import { ICONS } from '@/shared/ui/icons';
import type { PluginManifest, PluginPermission } from './host';

export const PERMISSIONS: readonly PluginPermission[] = ['network', 'storage', 'clipboard', 'audio-input', 'midi'];

/**
 * What a plugin folder says about itself in its `manifest.json` – read before any of its code runs, so the user sees
 * it before saying yes (MASTERPLAN 7.20).
 */
export interface PackageManifest {
  id: string;
  name: string;
  version: string;
  apiVersion: number;
  description: string;
  author: string;
  permissions: PluginPermission[];
  /** Its icon, a name of the app's icons (`OvIcon`). */
  icon?: string;
  /** Its ES module, relative to manifest.json (default `plugin.js`). */
  main: string;
}

/** A plugin's icon: its own when the app has it, else the general plugin icon. */
export const pluginIcon = (name?: string): string => (name && name in ICONS ? name : 'plugin');

/** What the user agreed to: the code's manifest must say the same. */
export type Expected = Pick<PackageManifest, 'id' | 'version' | 'permissions'>;

/**
 * Where a plugin is: a `.js`/`.mjs` address is a single module that declares nothing ahead; any other address is a
 * plugin folder or its `manifest.json`.
 */
export function packageUrls(url: string, base: string): { manifest: string } | { module: string } {
  const u = new URL(url, base);
  if (/\.m?js$/i.test(u.pathname)) {
    return { module: u.href };
  }
  if (!u.pathname.endsWith('/manifest.json')) {
    u.pathname = `${u.pathname.replace(/\/$/, '')}/manifest.json`;
  }
  return { manifest: u.href };
}

const invalid = (detail: string) => new AppError('plugin.invalidManifest', detail, { detail });

/** Checks a manifest.json; `manifestUrl` keeps its module inside the plugin's folder. */
export function parseManifest(raw: unknown, manifestUrl: string): PackageManifest & { moduleUrl: string } {
  const m = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const text = (key: string) => (typeof m[key] === 'string' ? (m[key] as string).trim() : '');
  const id = text('id');
  if (!/^[a-z0-9][a-z0-9.-]*$/.test(id)) {
    throw invalid('id');
  }
  for (const key of ['name', 'version']) {
    if (!text(key)) {
      throw invalid(key);
    }
  }
  if (typeof m.apiVersion !== 'number') {
    throw invalid('apiVersion');
  }
  const permissions = m.permissions ?? [];
  if (!Array.isArray(permissions) || permissions.some((p) => !PERMISSIONS.includes(p as PluginPermission))) {
    throw invalid('permissions');
  }
  const main = text('main') || 'plugin.js';
  const folder = new URL('./', manifestUrl).href;
  const moduleUrl = new URL(main, manifestUrl).href;
  // the code comes from the folder the user looked at – not from elsewhere
  if (!moduleUrl.startsWith(folder)) {
    throw invalid('main');
  }
  return {
    id,
    name: text('name'),
    version: text('version'),
    apiVersion: m.apiVersion,
    description: text('description'),
    author: text('author'),
    permissions: [...new Set(permissions as PluginPermission[])],
    ...(text('icon') ? { icon: text('icon') } : {}),
    main,
    moduleUrl,
  };
}

const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** The manifest.json is still the one the user looked at. */
export const unchanged = (expected: Expected, declared: PackageManifest) =>
  expected.id === declared.id && expected.version === declared.version && sameSet(expected.permissions, declared.permissions);

/** What differs between manifest.json and the code's own manifest: same id and version, no permission beyond it. */
export function mismatch(declared: PackageManifest, actual: PluginManifest): string | undefined {
  if (actual.id !== declared.id) {
    return `id ${actual.id}`;
  }
  if (actual.version !== declared.version) {
    return `version ${actual.version}`;
  }
  const extra = (actual.permissions ?? []).filter((p) => !declared.permissions.includes(p));
  return extra.length ? `permissions ${extra.join(', ')}` : undefined;
}
