import { provideService } from '@/plugin-host/serviceRegistry';
import type { OvaroDb } from '@/shared/storage/db';
import { createSettingsRepo } from './settingsRepo';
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

/** Loads the stored settings, saves every later change, applies the theme and offers the settings service. */
export async function startSettings(db: OvaroDb) {
  const settings = useSettings();
  await bindSettings(settings, createSettingsRepo(db));
  applyTheme(settings);
  provideService('settings', { mode: () => settings.mode });
  return settings;
}
