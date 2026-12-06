import type { Plugin } from '@/plugin-api';
import { aiAssistantPlugin } from './builtin/ai-assistant';
import { teamSyncPlugin } from './builtin/team-sync';
import { examplePlugin } from './builtin/example';
import { faqPlugin } from './builtin/faq';
import { guidePlugin } from './builtin/guide';
import { homePlugin } from './builtin/home';
import { languagesPlugin } from './builtin/languages';
import { formatCsvPlugin } from './builtin/format-csv';
import { formatJsonPlugin } from './builtin/format-json';
import { formatOvaroPlugin } from './builtin/format-ovaro';
import { rulesPlugin } from './builtin/rules';
import { templatesPlugin } from './builtin/templates';
import { inboxPlugin } from './builtin/inbox';
import { messagesPlugin } from './builtin/messages';
import { statusUpdatesPlugin } from './builtin/status-updates';
import { viewFilesPlugin } from './builtin/view-files';
import { viewNotePlugin } from './builtin/view-note';
import { viewOverviewPlugin } from './builtin/view-overview';
import { remoteApiPlugin } from './builtin/remote-api';
import { viewBoardPlugin } from './builtin/view-board';
import { viewCalendarPlugin } from './builtin/view-calendar';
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
  messagesPlugin,
  viewFilesPlugin,
  viewNotePlugin,
  rulesPlugin,
  templatesPlugin,
  formatOvaroPlugin,
  formatCsvPlugin,
  formatJsonPlugin,
  teamSyncPlugin,
  aiAssistantPlugin,
  faqPlugin,
  guidePlugin,
  ...(import.meta.env.MODE === 'production' ? [] : [examplePlugin]),
  // the remote API needs the dev server (its bridge): development only
  ...(import.meta.env.DEV ? [remoteApiPlugin] : []),
];
