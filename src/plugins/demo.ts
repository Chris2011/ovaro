import type { Plugin } from '@/plugin-api';
import { formsPlugin } from '../../plugins/forms/src';
import { goalsPlugin } from '../../plugins/goals/src';
import { pagesPlugin } from '../../plugins/pages/src';
import { reportingPlugin } from '../../plugins/reporting/src';
import { tablesPlugin } from '../../plugins/tables/src';
import { timeTrackingPlugin } from '../../plugins/time-tracking/src';
import { viewTimelinePlugin } from '../../plugins/view-timeline/src';
import { workloadPlugin } from '../../plugins/workload/src';
import { builtinPlugins } from './index';

/**
 * The plugins of the demo on the web (`vite build --mode demo`, ADR-009): the built-in ones without those that need
 * a server, a model or a key (AI assistant, remote API), and the installable ones that show what Ovaro can
 * do – built in here, so nobody installs anything. Left out: the ones that talk to other services (Asana, GitHub,
 * webhooks, AI helpers). Locally (`npm run dev`) the dev server has the AI proxy and the remote API, so they stay.
 */
const LEFT_OUT = new Set(import.meta.env.DEV ? [] : ['ai-assistant', 'remote-api', 'example']);

export const SHOWCASE: Plugin[] = [
  viewTimelinePlugin,
  formsPlugin,
  pagesPlugin,
  tablesPlugin,
  goalsPlugin,
  reportingPlugin,
  workloadPlugin,
  timeTrackingPlugin,
];

export const demoPlugins: Plugin[] = [
  ...builtinPlugins.filter((p) => !LEFT_OUT.has(p.manifest.id)),
  ...SHOWCASE.map((p) => ({ ...p, manifest: { ...p.manifest, builtin: true } })),
];
