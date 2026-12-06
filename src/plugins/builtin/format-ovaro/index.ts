import { defineAsyncComponent } from 'vue';
import { API_VERSION, type Plugin, type Workspace } from '@/plugin-api';
import de from './i18n/de.json';
import en from './i18n/en.json';

/**
 * Ovaro's own file format: the whole workspace as JSON in a `.ovaro` file – a backup. Restoring opens it as a new
 * workspace next to the others, it never overwrites one. Settings get a "Backup & restore" section.
 */
export const formatOvaroPlugin: Plugin = {
  manifest: {
    id: 'format-ovaro',
    name: 'format-ovaro.name',
    description: 'format-ovaro.description',
    version: '1.0.1',
    icon: 'archive',
    apiVersion: API_VERSION,
    builtin: true,
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    ctx.services.get('formats').register({
      id: 'ovaro',
      name: 'format-ovaro.format',
      extensions: ['ovaro'],
      mimeTypes: ['application/vnd.ovaro+json'],
      scopes: ['workspace'],
      // The core checks and migrates the result like a stored workspace and gives it a new id.
      read: async (file) => {
        const data = JSON.parse(ctx.services.get('formats').text(file)) as {
          format?: string;
          projectId?: string;
          data?: Partial<Workspace>;
        } & Workspace;
        // a single project (Import & Export → project): new things come in; the comparison on that page does the rest
        if (data.format === 'ovaro-project' && data.data) {
          return { kind: 'fragment', fragment: data.data, projectId: data.projectId };
        }
        return { kind: 'workspace', workspace: data };
      },
      write: async (ws) => ({ data: new Blob([JSON.stringify(ws)], { type: 'application/json' }), extension: 'ovaro' }),
    });
    ctx.ui.registerSettingsSection({
      id: 'backup',
      order: 50,
      component: defineAsyncComponent(() => import('./BackupSetting.vue')),
      props: { ctx },
    });
  },
};
