import type { Plugin } from '@/plugin-api';
import { aiAssistantPlugin } from './builtin/ai-assistant';
import { asanaSyncPlugin } from './builtin/asana-sync';
import { teamSyncPlugin } from './builtin/team-sync';
import { issueSyncPlugin } from './builtin/issue-sync';
import { webhooksPlugin } from './builtin/webhooks';
import { aiAssistsPlugin } from './builtin/ai-assists';
import { examplePlugin } from './builtin/example';
import { faqPlugin } from './builtin/faq';
import { guidePlugin } from './builtin/guide';
import { homePlugin } from './builtin/home';
import { languagesPlugin } from './builtin/languages';
import { goalsPlugin } from './builtin/goals';
import { portfoliosPlugin } from './builtin/portfolios';
import { reportingPlugin } from './builtin/reporting';
import { timeTrackingPlugin } from './builtin/time-tracking';
import { workloadPlugin } from './builtin/workload';
import { formatCsvPlugin } from './builtin/format-csv';
import { formatIcalPlugin } from './builtin/format-ical';
import { formatJsonPlugin } from './builtin/format-json';
import { formatOvaroPlugin } from './builtin/format-ovaro';
import { formatTrelloPlugin } from './builtin/format-trello';
import { pagesPlugin } from './builtin/pages';
import { tablesPlugin } from './builtin/tables';
import { formsPlugin } from './builtin/forms';
import { rulesPlugin } from './builtin/rules';
import { templatesPlugin } from './builtin/templates';
import { viewWorkflowPlugin } from './builtin/view-workflow';
import { inboxPlugin } from './builtin/inbox';
import { messagesPlugin } from './builtin/messages';
import { statusUpdatesPlugin } from './builtin/status-updates';
import { viewFilesPlugin } from './builtin/view-files';
import { viewNotePlugin } from './builtin/view-note';
import { viewOverviewPlugin } from './builtin/view-overview';
import { remoteApiPlugin } from './builtin/remote-api';
import { viewBoardPlugin } from './builtin/view-board';
import { viewCalendarPlugin } from './builtin/view-calendar';
import { viewGanttPlugin } from './builtin/view-gantt';
import { viewTimelinePlugin } from './builtin/view-timeline';
import { viewListPlugin } from './builtin/view-list';

/**
 * Core plugins shipped with Ovaro, in activation order. `languages` comes first, so the UI language is set before the
 * others show anything. The example plugin only ships outside production builds.
 */
export const builtinPlugins: Plugin[] = [
  languagesPlugin,
  homePlugin,
  inboxPlugin,
  viewOverviewPlugin,
  statusUpdatesPlugin,
  viewListPlugin,
  viewBoardPlugin,
  viewCalendarPlugin,
  viewTimelinePlugin,
  viewGanttPlugin,
  messagesPlugin,
  viewFilesPlugin,
  viewNotePlugin,
  rulesPlugin,
  formsPlugin,
  templatesPlugin,
  viewWorkflowPlugin,
  pagesPlugin,
  tablesPlugin,
  formatOvaroPlugin,
  formatCsvPlugin,
  // json before trello: both read .json, the first registered wins for a plain import
  formatJsonPlugin,
  formatTrelloPlugin,
  formatIcalPlugin,
  asanaSyncPlugin,
  teamSyncPlugin,
  issueSyncPlugin,
  webhooksPlugin,
  goalsPlugin,
  portfoliosPlugin,
  reportingPlugin,
  workloadPlugin,
  timeTrackingPlugin,
  aiAssistantPlugin,
  aiAssistsPlugin,
  faqPlugin,
  guidePlugin,
  ...(import.meta.env.MODE === 'production' ? [] : [examplePlugin]),
  // the remote API needs the dev server (its bridge): development only
  ...(import.meta.env.DEV ? [remoteApiPlugin] : []),
];
