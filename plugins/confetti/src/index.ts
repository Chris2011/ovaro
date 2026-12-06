import type { Plugin } from '@/plugin-api';
import pkg from '../package.json';
import { burst } from './burst';
import de from './i18n/de.json';
import en from './i18n/en.json';

/** Celebrations – an installable plugin package: a burst of confetti when a task is completed (see plugins/README.md). */
const plugin: Plugin = {
  manifest: {
    id: pkg.ovaro.id,
    name: 'confetti.name',
    description: 'confetti.description',
    version: pkg.version,
    icon: pkg.ovaro.icon,
    apiVersion: pkg.ovaro.apiVersion,
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    ctx.workspace.on((event) => {
      if (event.type === 'task.completed' && event.completed) {
        burst();
      }
    });
  },
};

export default plugin;
