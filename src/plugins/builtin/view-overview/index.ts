import { shallowReactive, type Component } from 'vue';
import { API_VERSION, AppError, type Disposable, type Id, type Plugin, type Workspace } from '@/plugin-api';
import de from './i18n/de.json';
import en from './i18n/en.json';
import OverviewView from './OverviewView.vue';

/** A block of the project Overview from another plugin (e.g. the status of `status-updates`); gets `project`. */
export interface OverviewSection {
  id: string;
  component: Component;
  props?: Record<string, unknown>;
  order?: number;
}

export interface OverviewService {
  registerSection(section: OverviewSection): Disposable;
}

declare module '@/plugin-api' {
  interface ServiceMap {
    overview: OverviewService;
  }
}

/** Only web and mail links: a resource URL ends up in an `href`. */
function safeUrl(raw: string): string | undefined {
  const url = raw.trim();
  if (!url) {
    return undefined;
  }
  const withScheme = /^[a-z][\w+.-]*:/i.test(url) ? url : `https://${url}`;
  return /^(https?:\/\/|mailto:)/i.test(withScheme) ? withScheme : undefined;
}

/**
 * Project Overview (MASTERPLAN 7.8): progress, description, brief, project roles, key resources, milestones, connected
 * goals and portfolios, and sections from other plugins through the `overview` service.
 */
export const viewOverviewPlugin: Plugin = {
  manifest: {
    id: 'view-overview',
    name: 'view-overview.name',
    description: 'view-overview.description',
    version: '1.0.1',
    icon: 'eye',
    apiVersion: API_VERSION,
    builtin: true,
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    const workspace = ctx.services.get('workspace');
    const sections = shallowReactive<OverviewSection[]>([]);
    const add = (section: OverviewSection): Disposable => {
      sections.push(section);
      return { dispose: () => sections.splice(sections.indexOf(section) >>> 0, 1) };
    };
    ctx.services.provide(
      'overview',
      { registerSection: add },
      { forPlugin: (_plugin, track) => ({ registerSection: (s) => track(add(s)) }) },
    );

    const project = (w: Workspace, id: Id) => {
      const p = w.projects[id];
      if (!p) {
        throw new AppError('projects.notFound', `Project "${id}" not found`, { id });
      }
      return p;
    };
    ctx.commands.register({
      id: 'resource.add',
      title: 'view-overview.commands.addResource',
      palette: false,
      undoable: true,
      description: 'Adds a key resource (a titled web link) to a project Overview.',
      params: {
        type: 'object',
        properties: {
          projectId: { type: 'string' },
          title: { type: 'string' },
          url: { type: 'string', description: 'http(s) or mailto link' },
        },
        required: ['projectId', 'url'],
      },
      run: (p: { projectId: Id; title?: string; url: string }) => {
        const url = safeUrl(p.url);
        if (!url) {
          throw new AppError('resource.invalidUrl', 'Only http(s) and mailto links are allowed');
        }
        workspace.mutate((w) => project(w, p.projectId).resources.push({ title: p.title?.trim() || url, url }));
      },
    });
    ctx.commands.register({
      id: 'resource.remove',
      title: 'view-overview.commands.removeResource',
      palette: false,
      undoable: true,
      description: 'Removes the key resource at `index` from a project Overview.',
      params: {
        type: 'object',
        properties: { projectId: { type: 'string' }, index: { type: 'integer', minimum: 0 } },
        required: ['projectId', 'index'],
      },
      run: (p: { projectId: Id; index: number }) => {
        workspace.mutate((w) => project(w, p.projectId).resources.splice(p.index, 1));
      },
    });

    ctx.ui.registerProjectView({
      kind: 'overview',
      label: 'views.overview',
      icon: 'dashboard',
      component: OverviewView,
      props: { ctx, sections },
      order: 5,
    });
  },
};
