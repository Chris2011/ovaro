import type { Id, LinkOption, Workspace } from '@/plugin-api';
import type { Links } from './engine';
import type { ProviderId } from './types';

/** What to type after `#` in a description or comment to link an issue of that service. */
export const LINK_PREFIX: Record<ProviderId, string> = {
  github: 'gh',
  gitlab: 'gl',
  bitbucket: 'bb',
  jira: 'jira',
  redmine: 'redmine',
  trello: 'trello',
};

/**
 * The imported issues of a service as links, grouped by project: the open project (`here`) first, in a project the
 * open issues first, newest on top. The link is the issue's own address, so it works in Ovaro and on the service.
 */
export function issueOptions(ws: Workspace, links: Links, provider: ProviderId, query: string, here?: Id): LinkOption[] {
  const words = query.toLowerCase().split(/\s+/);
  return Object.entries(links.tasks)
    .flatMap(([id, link]) => {
      const task = ws.tasks[id];
      const project = ws.projects[link.projectId];
      const repo = links.projects[link.projectId]?.repo;
      if (!task || !repo || project?.source?.app !== provider) {
        return [];
      }
      const hay = `#${link.key} ${task.name} ${project.name}`.toLowerCase();
      if (!words.every((w) => hay.includes(w))) {
        return [];
      }
      // a Trello card has no number people know
      const number = { jira: link.key, trello: '' }[provider as string] ?? `#${link.key}`;
      const ref = { jira: link.key, trello: `${repo.name}:` }[provider as string] ?? `${repo.name}#${link.key}`;
      const title = `${ref} ${task.name}`.replaceAll(/[[\]]/g, '');
      const url = link.url.replaceAll('(', '%28').replaceAll(')', '%29');
      return [
        { id, projectId: project.id, label: task.name, number, group: project.name, done: task.completed, insert: `[${title}](${url})` },
      ];
    })
    .sort(
      (a, b) =>
        Number(b.projectId === here) - Number(a.projectId === here) ||
        a.group.localeCompare(b.group) ||
        a.projectId.localeCompare(b.projectId) ||
        Number(a.done) - Number(b.done) ||
        b.number.localeCompare(a.number, undefined, { numeric: true }),
    )
    .map(({ projectId: _projectId, ...option }) => option);
}
