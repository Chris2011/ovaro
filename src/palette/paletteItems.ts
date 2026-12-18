import type { CommandRegistry } from '@/commands/registry';
import { formatKeybinding } from '@/commands/keybindings';
import { tr } from '@/shared/i18n/i18n';
import { searchWorkspace, type SearchHit } from '@/workspace/queries';
import type { Workspace } from '@/workspace/types';
import { fuzzyScore } from './fuzzyScore';

/** One row of the command bar: a command to run, or a thing to open. */
export interface PaletteItem {
  id: string;
  group: 'recent' | 'here' | 'create' | 'commands' | 'tasks' | 'projects' | 'people' | 'goals' | 'portfolios' | 'pages' | 'tags' | 'teams';
  label: string;
  /** Second line / right side: project of a task, email of a person, category of a command. */
  hint?: string;
  icon: string;
  keys?: string;
  completed?: boolean;
  /** What happens: a command with params. */
  command: string;
  params?: unknown;
}

const HIT_GROUP: Record<SearchHit['kind'], PaletteItem['group']> = {
  task: 'tasks',
  project: 'projects',
  user: 'people',
  goal: 'goals',
  portfolio: 'portfolios',
  page: 'pages',
  tag: 'tags',
  team: 'teams',
};
const GROUP_ORDER: PaletteItem['group'][] = ['here', 'projects', 'tasks', 'people', 'portfolios', 'goals', 'pages', 'tags', 'teams'];
const HIT_ICON: Record<SearchHit['kind'], string> = {
  task: 'check-circle',
  project: 'board',
  user: 'user',
  goal: 'target',
  portfolio: 'portfolio',
  page: 'files',
  tag: 'tag',
  team: 'users',
};

/** Where a hit opens: tasks in the pane, everything else on its page. */
function openOf(hit: SearchHit): Pick<PaletteItem, 'command' | 'params'> {
  switch (hit.kind) {
    case 'task':
      return { command: 'task.open', params: { id: hit.id } };
    case 'project':
      return { command: 'project.open', params: { id: hit.id } };
    case 'user':
      return { command: 'palette.go', params: { path: `/people/${hit.id}` } };
    case 'team':
      return { command: 'palette.go', params: { path: `/teams/${hit.id}` } };
    default:
      return { command: 'palette.go', params: { path: `/${hit.kind}s/${hit.id}` } };
  }
}

/** Prefixes narrow the search: `>` commands, `@` people, `#` projects, `/` pages. */
export function splitPrefix(query: string): { scope?: 'commands' | 'people' | 'projects' | 'pages'; text: string } {
  const scopes = { '>': 'commands', '@': 'people', '#': 'projects', '/': 'pages' } as const;
  const first = query.trimStart()[0] as keyof typeof scopes | undefined;
  return first && first in scopes ? { scope: scopes[first], text: query.trimStart().slice(1).trim() } : { text: query.trim() };
}

function commandItems(commands: CommandRegistry, text: string): PaletteItem[] {
  return commands
    .list()
    .filter((c) => c.palette !== false && commands.isEnabled(c.id))
    .map((c) => {
      const label = tr(c.title);
      const hint = c.category ? tr(`categories.${c.category}`) : '';
      const first = c.keybinding ? [c.keybinding].flat()[0] : undefined;
      const item: PaletteItem = {
        id: `cmd:${c.id}`,
        group: 'commands',
        label,
        hint,
        icon: 'keyboard',
        keys: first ? formatKeybinding(first) : undefined,
        command: c.id,
      };
      return { item, score: fuzzyScore(`${label} ${hint} ${c.id}`, text) ?? -1 };
    })
    .filter((x) => x.score >= 0)
    .sort((a, b) => a.score - b.score || a.item.label.localeCompare(b.item.label))
    .map((x) => x.item);
}

function recentItems(ws: Workspace): PaletteItem[] {
  return ws.recent.flatMap((ref) => {
    const [kind, id] = ref.split(':') as [string, string];
    const entity =
      kind === 'project' ? ws.projects[id] : kind === 'portfolio' ? ws.portfolios[id] : kind === 'goal' ? ws.goals[id] : undefined;
    if (!entity) {
      return [];
    }
    const hit: SearchHit = { kind: kind as SearchHit['kind'], id, title: 'name' in entity ? entity.name : '' };
    return [{ id: `recent:${ref}`, group: 'recent' as const, label: hit.title, icon: HIT_ICON[hit.kind], ...openOf(hit) }];
  });
}

/**
 * The command bar's rows for a query: recents when empty; otherwise matching things (tasks, projects, people …),
 * matching commands and "create task <query>". Prefixes limit it to one kind. The tasks of the open project
 * (`projectId`) come first, as a group of their own.
 */
export function paletteItems(ws: Workspace, commands: CommandRegistry, query: string, projectId?: string): PaletteItem[] {
  const { scope, text } = splitPrefix(query);
  if (!text && !scope) {
    return [...recentItems(ws), ...commandItems(commands, '').slice(0, 8)];
  }
  if (scope === 'commands') {
    return commandItems(commands, text);
  }
  const wanted = scope === 'people' ? 'user' : scope === 'projects' ? 'project' : scope === 'pages' ? 'page' : undefined;
  const hits = text
    ? searchWorkspace(ws, text, wanted ? 40 : 8, projectId).filter((h) => !wanted || h.kind === wanted)
    : wanted === 'user'
      ? Object.values(ws.users).map((u): SearchHit => ({ kind: 'user', id: u.id, title: u.name, context: u.email }))
      : wanted === 'project'
        ? Object.values(ws.projects)
            .filter((p) => p.kind === 'project')
            .map((p): SearchHit => ({ kind: 'project', id: p.id, title: p.name }))
        : Object.values(ws.pages).map((p): SearchHit => ({ kind: 'page', id: p.id, title: p.title }));
  const things = hits
    .map((h) => ({
      id: `${h.kind}:${h.id}`,
      group: h.here ? ('here' as const) : HIT_GROUP[h.kind],
      label: h.title,
      hint: h.context,
      icon: HIT_ICON[h.kind],
      completed: h.completed,
      ...openOf(h),
    }))
    // one section per kind, the open project's tasks and the projects first
    .sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group));
  const create: PaletteItem[] =
    !scope && text
      ? [
          {
            id: 'create:task',
            group: 'create',
            label: tr('palette.createTask', { name: text }),
            icon: 'add',
            command: 'palette.createTask',
            params: { name: text },
          },
        ]
      : [];
  const cmds = scope ? [] : commandItems(commands, text).slice(0, 6);
  return [...things, ...cmds, ...create];
}
