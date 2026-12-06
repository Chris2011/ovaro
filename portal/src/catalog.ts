/**
 * What the portal shows: `catalog.json` next to the page (written by `scripts/plugin-catalog.mjs`) – the plugins to
 * install. The built-in ones come with Ovaro and are not listed. Ovaro runs on the user's computer, so a plugin is
 * installed from its address: the portal copies it. `?app=<url>` (e.g. `?app=http://localhost:5173/`) makes the
 * button open that Ovaro with the address filled in instead.
 */
export interface PortalPlugin {
  id: string;
  name: string;
  description: string;
  version: string;
  author?: string;
  /** A name of the app's icons (`OvIcon`). */
  icon?: string;
  /** Its group on the app's Plugins page (`planning`, `strategy` …; `more` for the others). */
  group: string;
  /** The plugin's folder, relative to the portal. */
  url: string;
  /** The rights its manifest.json asks for. */
  permissions?: string[];
  /** Its README as Markdown, without title and picture. */
  readme: string;
  /** A picture of it, relative to the page. */
  picture?: string;
}

export const GROUPS: Record<string, string> = {
  planning: 'Planning',
  automation: 'Automation',
  strategy: 'Strategy',
  knowledge: 'Knowledge',
  ai: 'AI',
  developer: 'Developer',
  more: 'More',
};

/** The rights a plugin may ask for, as the app's Plugins page names them. */
export const PERMISSIONS: Record<string, string> = {
  network: 'Talk to other websites',
  storage: 'Keep its own data in this browser',
  clipboard: 'Read and write the clipboard',
  'audio-input': 'Use the microphone',
  midi: 'Use MIDI devices',
};

/** Where to get Ovaro: its installers, the web build and the Docker images. */
export const DOWNLOAD_URL = 'https://github.com/Chris2011/ovaro/releases/latest';

export async function loadCatalog(): Promise<PortalPlugin[]> {
  const response = await fetch('catalog.json', { cache: 'no-cache' });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return ((await response.json()) as { plugins: PortalPlugin[] }).plugins;
}

/** The address Ovaro installs the plugin from. */
export const pluginAddress = (plugin: PortalPlugin): string => new URL(plugin.url, location.href).href;

/** With `?app=<url>`: that Ovaro's Plugins page with the plugin's address filled in. */
export function installLink(plugin: PortalPlugin): string | undefined {
  const app = new URLSearchParams(location.search).get('app');
  if (!app) {
    return undefined;
  }
  const page = new URL('plugins', new URL(app, location.href));
  page.searchParams.set('install', pluginAddress(plugin));
  return page.href;
}
