import { afterEach, describe, expect, it } from 'vitest';
import { linkSourceAt, linkSources, registerLinkSource } from '@/task/linkSources';
import type { Workspace } from '@/workspace/types';
import { emptyLinks, type Links } from '../../plugins/issue-sync/src/engine';
import { issueOptions } from '../../plugins/issue-sync/src/linkIssues';

/** `#gh`, `#gl`, `#bb` in a description or comment: links to the imported issues of that service. */
describe('issue links', () => {
  const project = (id: string, name: string, app: string) => ({ id, name, kind: 'project', source: { app, label: app, id } });
  const task = (id: string, name: string, completed = false) => ({ id, name, completed });
  const ws = {
    projects: { a: project('a', 'acme/app', 'github'), z: project('z', 'acme/zoo', 'github'), l: project('l', 'lab', 'gitlab') },
    tasks: {
      1: task('1', 'Fix [login]'),
      2: task('2', 'Old bug', true),
      3: task('3', 'New lion'),
      4: task('4', 'Lab work'),
      5: task('5', 'Dark mode'),
    },
  } as unknown as Workspace;
  const link = (projectId: string, key: string, url = `https://x.test/${projectId}/${key}`) =>
    ({ projectId, key, url }) as Links['tasks'][string];
  const repo = (name: string) => ({ connectionId: 'c', live: true, repo: { id: name, name, url: '' } });
  const links: Links = {
    ...emptyLinks(),
    projects: { a: repo('acme/app'), z: repo('acme/zoo'), l: repo('team/lab') },
    tasks: { 1: link('a', '9'), 2: link('a', '30'), 3: link('z', '2'), 4: link('l', '1'), 5: link('a', '12'), gone: link('a', '99') },
  };
  const names = (...args: Parameters<typeof issueOptions>) => issueOptions(...args).map((o) => `${o.group} ${o.number}`);

  it('lists one service, grouped by project: open issues first, newest on top, the open project before the others', () => {
    expect(names(ws, links, 'github', '')).toEqual(['acme/app #12', 'acme/app #9', 'acme/app #30', 'acme/zoo #2']);
    expect(names(ws, links, 'github', '', 'z')[0]).toBe('acme/zoo #2');
    expect(names(ws, links, 'gitlab', '')).toEqual(['lab #1']);
    expect(names(ws, links, 'bitbucket', '')).toEqual([]);
  });

  it('filters by number, title and project, and links to the issue itself', () => {
    expect(names(ws, links, 'github', 'zoo lion')).toEqual(['acme/zoo #2']);
    expect(issueOptions(ws, links, 'github', '#9')[0]?.insert).toBe('[acme/app#9 Fix login](https://x.test/a/9)');
  });

  it('a Trello card shows no number: people do not know one', () => {
    const board = { ...ws, projects: { ...ws.projects, a: project('a', 'Plans', 'trello') } } as unknown as Workspace;
    const [card] = issueOptions(board, links, 'trello', 'login');
    expect([card!.number, card!.insert]).toEqual(['', '[acme/app: Fix login](https://x.test/a/9)']);
  });

  describe('typing the prefix', () => {
    afterEach(() => linkSources.splice(0));

    it('is recognised at the start of a word, with or without words to filter by', () => {
      registerLinkSource({ id: 'gh', prefix: 'gh', find: () => [], empty: '' });
      expect(linkSourceAt('#gh')).toMatchObject({ start: 0, query: '' });
      expect(linkSourceAt('see\n#GH login bug')).toMatchObject({ start: 4, query: 'login bug' });
      expect(linkSourceAt('see #ghost')).toBeUndefined();
      expect(linkSourceAt('a#gh')).toBeUndefined();
      expect(linkSourceAt('#gl')).toBeUndefined();
    });
  });
});
