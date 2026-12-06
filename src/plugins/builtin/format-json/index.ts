import { API_VERSION, type Plugin } from '@/plugin-api';
import de from './i18n/de.json';
import en from './i18n/en.json';
import { apiJsonToFragment, ovaroJsonToFragment, projectToApiJson, type ApiTask, type Fragment } from './json';

/**
 * JSON import and export of a project: tasks in the shape of the common work-management REST API
 * (`{ data: [{ gid, name, notes, assignee, memberships, custom_fields … }] }`); also reads Ovaro's own project JSON
 * (records like a template). Imports become a new project.
 */
export const formatJsonPlugin: Plugin = {
  manifest: {
    id: 'format-json',
    name: 'format-json.name',
    description: 'format-json.description',
    version: '1.0.1',
    icon: 'code',
    apiVersion: API_VERSION,
    builtin: true,
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    const formats = ctx.services.get('formats');
    formats.register({
      id: 'json',
      name: 'format-json.format',
      extensions: ['json'],
      mimeTypes: ['application/json'],
      scopes: ['project'],
      read: async (file, ws) => {
        const data = JSON.parse(formats.text(file)) as { data?: unknown } & Fragment;
        if (Array.isArray(data.data)) {
          const { fragment, projectId } = apiJsonToFragment(data.data as ApiTask[], ws, file.name.replace(/\.[^.]+$/, ''));
          return { kind: 'fragment', fragment, projectId };
        }
        if (data.tasks && typeof data.tasks === 'object') {
          const { fragment, projectId } = ovaroJsonToFragment(data, ws);
          return { kind: 'fragment', fragment, ...(projectId ? { projectId } : {}) };
        }
        throw new Error('Neither { data: [tasks] } nor an Ovaro project');
      },
      write: async (ws, scope) => ({
        data: new Blob([JSON.stringify(projectToApiJson(ws, scope.projectId ?? ''), null, 2)], { type: 'application/json' }),
        extension: 'json',
      }),
    });
    ctx.commands.register({
      id: 'format-json.exportProject',
      title: 'format-json.exportProject',
      palette: false,
      remote: false,
      description: 'Downloads a project as JSON (tasks in the common work-management API shape).',
      params: { type: 'object', properties: { projectId: { type: 'string' } }, required: ['projectId'] },
      run: async (p: { projectId: string }) => {
        const r = await ctx.commands.execute('data.export', { formatId: 'json', projectId: p.projectId });
        if (!r.ok) {
          throw r.error;
        }
      },
    });
    ctx.ui.registerProjectMenuItem({
      id: 'export',
      label: 'format-json.exportProject',
      icon: 'download',
      command: 'format-json.exportProject',
    });
  },
};
