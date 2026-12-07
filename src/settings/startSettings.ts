import { provideService } from '@/plugin-host/serviceRegistry';
import type { Backend } from '@/backend/backend';
import { applyTheme, bindSettings, useSettings, type UiMode } from './settingsStore';

/** What plugins may read from the app settings: `ctx.services.get('settings')`. Changes go through commands. */
export interface SettingsService {
  /** Simple or pro mode, reactive (read it inside `computed`). */
  mode(): UiMode;
}

declare module '@/plugin-api' {
  interface ServiceMap {
    settings: SettingsService;
  }
}

/** Loads the account's settings from the server, saves every later change, applies the theme and offers the settings service. */
export async function startSettings(backend: Backend) {
  const settings = useSettings();
  await bindSettings(settings, backend.settings);
  applyTheme(settings);
  provideService('settings', { mode: () => settings.mode });
  return settings;
}
