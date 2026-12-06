import type { Plugin } from '@/plugin-api';
import { formsPlugin } from '../../plugins/forms/src';
import { goalsPlugin } from '../../plugins/goals/src';
import { pagesPlugin } from '../../plugins/pages/src';
import { portfoliosPlugin } from '../../plugins/portfolios/src';
import { reportingPlugin } from '../../plugins/reporting/src';
import { tablesPlugin } from '../../plugins/tables/src';
import { timeTrackingPlugin } from '../../plugins/time-tracking/src';
import { viewGanttPlugin } from '../../plugins/view-gantt/src';
import { viewTimelinePlugin } from '../../plugins/view-timeline/src';
import { viewWorkflowPlugin } from '../../plugins/view-workflow/src';
import { workloadPlugin } from '../../plugins/workload/src';
import { builtinPlugins } from './index';

/**
 * The plugins of the demo on the web (`vite build --mode demo`, ADR-009): the built-in ones without those that need
 * a server, a model or a key (AI assistant, team sync, remote API), and the installable ones that show what Ovaro can
 * do – built in here, so nobody installs anything. Left out: the ones that talk to other services (Asana, GitHub,
 * webhooks, AI helpers).
 */
const LEFT_OUT = new Set(['ai-assistant', 'team-sync', 'remote-api', 'example']);

const SHOWCASE: Plugin[] = [
  viewTimelinePlugin,
  viewGanttPlugin,
  viewWorkflowPlugin,
  formsPlugin,
  pagesPlugin,
  tablesPlugin,
  goalsPlugin,
  reportingPlugin,
  portfoliosPlugin,
  workloadPlugin,
  timeTrackingPlugin,
];

export const demoPlugins: Plugin[] = [
  ...builtinPlugins.filter((p) => !LEFT_OUT.has(p.manifest.id)),
  ...SHOWCASE.map((p) => ({ ...p, manifest: { ...p.manifest, builtin: true } })),
];
