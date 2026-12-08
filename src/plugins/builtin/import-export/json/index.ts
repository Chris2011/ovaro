import { AppError, type PluginContext } from '@/plugin-api';
import { apiJsonToFragment, ovaroJsonToFragment, projectToApiJson, type ApiTask, type Fragment } from './json';

/**
 * JSON import and export of a project: tasks in the shape of the common work-management REST API
 * (`{ data: [{ gid, name, notes, assignee, memberships, custom_fields … }] }`); also reads Ovaro's own project JSON
 * (records like a template). Imports become a new project.
 */
export function activateJson(ctx: PluginContext): void {
  const formats = ctx.services.get('formats');
  formats.register({
    id: 'json',
    name: 'format-json.format',
    extensions: ['json'],
    mimeTypes: ['application/json'],
    scopes: ['project'],
    read: async (file, ws) => {
      const data = JSON.parse(formats.text(file)) as { data?: unknown; format?: unknown } & Fragment;
      // a file of another kind (e.g. an Asana backup of the Asana sync plugin): its plugin reads it, not this one
      if (typeof data.format === 'string') {
        throw new AppError('format.needsPlugin', `"${file.name}" is a ${data.format} file`, { name: file.name, format: data.format });
      }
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
    id: 'json-export',
    label: 'format-json.exportProject',
    icon: 'download',
    command: 'format-json.exportProject',
  });
}
