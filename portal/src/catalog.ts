/**
 * What the portal shows: `catalog.json` next to the page (written by `scripts/plugin-catalog.mjs`) and where the app
 * is – one folder up on GitHub Pages (`/<repository>/` beside `/<repository>/portal/`), or `?app=<url>` (e.g.
 * `?app=http://localhost:5173/` while developing).
 */
export interface PortalPlugin {
  id: string;
  name: string;
  description: string;
  version: string;
  /** Its group on the app's Plugins page; `community` for the installable ones. */
  package: string;
  /** `builtin`: comes with Ovaro; `catalog`: installed from its address. */
  source: 'builtin' | 'catalog';
  author?: string;
  /** Installable ones: the plugin's folder, relative to the app. */
  url?: string;
  /** Installable ones: the rights its manifest.json asks for (none known for a single module). */
  permissions?: string[];
  /** Its README as Markdown, without title and picture. */
  readme: string;
  /** A picture of it, relative to the page. */
  picture?: string;
}

export const PACKAGES: Record<string, string> = {
  shared: 'For everyone',
  planning: 'Planning',
  automation: 'Automation',
  strategy: 'Strategy',
  knowledge: 'Knowledge',
  ai: 'AI',
  developer: 'Developer',
  community: 'Install more',
};

/** The rights a plugin may ask for, as the app's Plugins page names them. */
export const PERMISSIONS: Record<string, string> = {
  network: 'Talk to other websites',
  storage: 'Keep its own data in this browser',
  clipboard: 'Read and write the clipboard',
  'audio-input': 'Use the microphone',
  midi: 'Use MIDI devices',
};

export const appUrl = (): string => new URL(new URLSearchParams(location.search).get('app') ?? '../', location.href).href;

export async function loadCatalog(): Promise<PortalPlugin[]> {
  const response = await fetch('catalog.json', { cache: 'no-cache' });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return ((await response.json()) as { plugins: PortalPlugin[] }).plugins;
}

/** Where the button leads: the app's Plugins page – for an installable plugin with its address filled in. */
export function installLink(plugin: PortalPlugin): string {
  const app = appUrl();
  const page = new URL('plugins', app);
  if (plugin.url) {
    page.searchParams.set('install', new URL(plugin.url, app).href);
  }
  return page.href;
}
