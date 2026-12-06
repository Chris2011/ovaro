import { type Plugin } from '@/plugin-api';
import de from './i18n/de.json';
import en from './i18n/en.json';
import WorkflowView from './WorkflowView.vue';
import pkg from '../package.json';

/**
 * The Workflow tab of a project (MASTERPLAN 7.14): intake (forms, task templates, other projects), then the sections
 * with the rules that fire when tasks move there. Rules open in the builder of the `rules` plugin.
 */
export const viewWorkflowPlugin: Plugin = {
  manifest: {
    id: 'view-workflow',
    name: 'view-workflow.name',
    description: 'view-workflow.description',
    version: pkg.version,
    icon: pkg.ovaro.icon,
    apiVersion: pkg.ovaro.apiVersion,
    package: 'automation',
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    ctx.ui.registerProjectView({
      kind: 'workflow',
      label: 'views.workflow',
      icon: 'workflow',
      component: WorkflowView,
      props: { ctx },
      order: 65,
    });
  },
};

export default viewWorkflowPlugin;
