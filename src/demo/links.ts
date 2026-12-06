/** Where to get Ovaro: its installers, the web build and the Docker images. */
export const DOWNLOAD_URL = 'https://github.com/Chris2011/ovaro/releases/latest';

/** The plugin portal: one folder up from the demo (`/<repository>/demo/` beside `/<repository>/`). */
export const PORTAL_URL = new URL('../', new URL(import.meta.env.BASE_URL, location.origin)).href;
