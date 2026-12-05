import { shallowRef } from 'vue';
import type { CommandRegistry } from '@/commands/registry';
import { toast } from '@/toast/toasts';

/** A new version is downloaded and waits for a reload (reactive; the update banner shows it). */
export const updateReady = shallowRef(false);

/**
 * The installed web app (MASTERPLAN 7.11): registers the service worker that keeps the app, its fonts, the SoundFont
 * and the samples for offline use, says once when that is done, and offers `app.update` when a new version waits.
 * Production builds only – in development every change would otherwise hide behind the cache.
 */
export function startPwa(commands: CommandRegistry): void {
  if (import.meta.env.DEV || !('serviceWorker' in navigator)) {
    return;
  }
  let update: (reload?: boolean) => Promise<void> = async () => {};
  void import('virtual:pwa-register').then(({ registerSW }) => {
    update = registerSW({
      onNeedRefresh: () => (updateReady.value = true),
      onOfflineReady: () => toast({ kind: 'success', text: 'pwa.offlineReady' }),
    });
  });
  commands.register({
    id: 'app.update',
    title: 'commands.update',
    category: 'app',
    when: () => updateReady.value,
    run: () => update(true),
  });
}
