import type { Plugin } from '@/plugin-api';
import pkg from '../package.json';
import de from './i18n/de.json';
import en from './i18n/en.json';
import MiroView from './MiroView.vue';

/** Miro boards: a project tab that shows a board. The link is a setting of the tab, so it is in the workspace and undoable. */
export const miroPlugin: Plugin = {
  manifest: {
    id: 'miro',
    name: 'miro.name',
    description: 'miro.description',
    version: pkg.version,
    icon: pkg.ovaro.icon,
    apiVersion: pkg.ovaro.apiVersion,
    permissions: ['network'],
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    ctx.ui.registerProjectView({ kind: 'miro', label: 'miro.tab', icon: pkg.ovaro.icon, component: MiroView, props: { ctx }, order: 96 });
  },
};

export default miroPlugin;
