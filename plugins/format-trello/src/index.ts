import { type Plugin } from '@/plugin-api';
import de from './i18n/de.json';
import en from './i18n/en.json';
import { isTrelloBoard, trelloToFragment } from './trello';
import pkg from '../package.json';

/**
 * Trello import: a board's JSON export becomes a new project – lists as sections, cards as tasks, labels as tags,
 * checklists as subtasks, members as people. Run "Import Trello board" from the command palette.
 */
export const formatTrelloPlugin: Plugin = {
  manifest: {
    id: 'format-trello',
    name: 'format-trello.name',
    description: 'format-trello.description',
    version: pkg.version,
    icon: pkg.ovaro.icon,
    apiVersion: pkg.ovaro.apiVersion,
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    const formats = ctx.services.get('formats');
    formats.register({
      id: 'trello',
      name: 'format-trello.format',
      extensions: ['json'],
      scopes: [],
      read: async (file, ws) => {
        const data: unknown = JSON.parse(formats.text(file));
        if (!isTrelloBoard(data)) {
          throw new Error('Not a Trello board export (lists and cards are missing)');
        }
        const { fragment, projectId } = trelloToFragment(data, ws);
        return { kind: 'fragment', fragment, projectId };
      },
    });
    ctx.commands.register({
      id: 'format-trello.import',
      title: 'format-trello.import',
      category: 'app',
      remote: false,
      description: 'Picks a Trello board JSON export and imports it as a new project.',
      run: async () => {
        const r = await ctx.commands.execute('data.import', { formatId: 'trello' });
        if (!r.ok) {
          throw r.error;
        }
        return r.value;
      },
    });
  },
};

export default formatTrelloPlugin;
