/**
 * Installs the service worker of the built app (public/sw.js), so Ovaro opens without a network and can be installed
 * as an app. Not during development (the dev server's live reload and a cache do not mix) and not in the desktop app.
 */
export function registerServiceWorker(): void {
  // the desktop app (Tauri) has its files on disk: no service worker there
  if (import.meta.env.PROD && 'serviceWorker' in navigator && !('__TAURI_INTERNALS__' in window)) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register(`${import.meta.env.BASE_URL}sw.js`)
        .catch((error: unknown) => console.warn('[ovaro] service worker not installed', error));
    });
  }
}
