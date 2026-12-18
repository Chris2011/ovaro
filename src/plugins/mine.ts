import type { Plugin } from '@/plugin-api';
import { aiAssistsPlugin } from '../../plugins/ai-assists/src';
import { asanaSyncPlugin } from '../../plugins/asana-sync/src';
import { issueSyncPlugin } from '../../plugins/issue-sync/src';
import { miroPlugin } from '../../plugins/miro/src';
import { moreFormatsPlugin } from '../../plugins/more-formats/src';
import { webhooksPlugin } from '../../plugins/webhooks/src';
import { SHOWCASE } from './demo';
import { builtinPlugins } from './index';

/**
 * The plugins of `npm run dev:mine`: the built-in ones and the installable ones straight from the repository, so they
 * are there without installing and always as new as the code.
 */
export const minePlugins: Plugin[] = [
  ...builtinPlugins,
  ...[...SHOWCASE, asanaSyncPlugin, issueSyncPlugin, miroPlugin, moreFormatsPlugin, webhooksPlugin, aiAssistsPlugin].map((p) => ({
    ...p,
    manifest: { ...p.manifest, builtin: true },
  })),
];
