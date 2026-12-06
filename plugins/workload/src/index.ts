import { type Plugin } from '@/plugin-api';
import de from './i18n/de.json';
import en from './i18n/en.json';
import WorkloadPage from './WorkloadPage.vue';
import pkg from '../package.json';

/**
 * Workload (MASTERPLAN 7.15): effort per person and day or week against their capacity – by task count, estimated
 * hours or a number field – with vacations, and tasks dragged to another person or day to rebalance. Uses the core
 * commands `task.update` and `user.update`; it brings no commands of its own.
 */
export const workloadPlugin: Plugin = {
  manifest: {
    id: 'workload',
    name: 'workload.name',
    description: 'workload.description',
    version: pkg.version,
    icon: pkg.ovaro.icon,
    apiVersion: pkg.ovaro.apiVersion,
    package: 'strategy',
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    ctx.ui.registerRoute({ path: '/workload', component: WorkloadPage, props: { ctx }, meta: { hub: 'strategy' } });
    ctx.ui.registerNavItem({ id: 'workload', hub: 'strategy', label: 'workload.name', icon: 'users', to: '/workload', order: 30 });
  },
};

export default workloadPlugin;
