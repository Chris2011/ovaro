import { API_VERSION, type Plugin } from '@/plugin-api';
import { activateBackup } from './backup';
import { activateCsv } from './csv';
import de from './i18n/de.json';
import en from './i18n/en.json';
import { activateJson } from './json';

/**
 * Import and export: CSV and JSON of a project (`csv/`, `json/`) and the backup of a whole workspace as a `.ovaro`
 * file (`backup/`). Each registers its data format with the `formats` service.
 */
export const importExportPlugin: Plugin = {
  manifest: {
    id: 'import-export',
    name: 'import-export.name',
    description: 'import-export.description',
    version: '1.0.2',
    icon: 'archive',
    apiVersion: API_VERSION,
    builtin: true,
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    activateCsv(ctx);
    activateJson(ctx);
    activateBackup(ctx);
  },
};
