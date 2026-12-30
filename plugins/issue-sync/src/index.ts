import { useIntervalFn } from '@vueuse/core';
import { shallowRef, watch } from 'vue';
import { AppError, COLORS, newId, type Id, type Plugin, type PluginContext, type Workspace } from '@/plugin-api';
import {
  applyIncoming,
  commentWork,
  emptyLinks,
  FIELDS,
  planSync,
  resolve,
  type Applied,
  type IncomingComment,
  type Known,
  type Links,
} from './engine';
import de from './i18n/de.json';
import en from './i18n/en.json';
import { createHookListener, hookUrl, newHookKey } from './hooks';
import IssueSyncPage from './IssueSyncPage.vue';
import { issueOptions, LINK_PREFIX } from './linkIssues';
import { PROVIDER_LABEL, providerFor, valuesOf } from './providers';
import RepoActivity from './RepoActivity.vue';
import {
  PROVIDERS,
  RELAYED,
  TICKETS_ONLY,
  type Connection,
  type Issue,
  type IssueValues,
  type Provider,
  type ProviderId,
  type Repo,
} from './types';
import pkg from '../package.json';

export interface SyncReport {
  created: number;
  pulled: number;
  pushed: number;
  conflicts: number;
  comments: number;
}

/** What the page shows: connections (without tokens; `relayed`: through the Ovaro server), the links of the open workspace, a running job, errors. */
export const state = shallowRef<{
  connections: (Omit<Connection, 'token' | 'relay'> & { relayed: boolean })[];
  links: Links;
  busy?: Id;
  errors: Record<Id, string>;
}>({ connections: [], links: emptyLinks(), errors: {} });

let stopAll: (() => void) | undefined;

const colorAt = (i: number) => COLORS[i % COLORS.length]!;

/**
 * Repositories and tickets (ADR-008): GitHub, GitLab and Bitbucket repositories, Jira and Redmine projects and Trello
 * boards become Ovaro projects, their issues (cards) become tasks. Pull requests, merge requests, discussions and code stay where they are – the project's
 * "Repository" tab lists the open ones with a link. Each project syncs both ways (three-way merge, conflicts are shown,
 * nothing is overwritten) or, after the import, not at all. Tokens stay on this device.
 */
export const issueSyncPlugin: Plugin = {
  manifest: {
    id: 'issue-sync',
    name: 'issue-sync.name',
    description: 'issue-sync.description',
    version: pkg.version,
    icon: pkg.ovaro.icon,
    apiVersion: pkg.ovaro.apiVersion,
    package: 'developer',
    permissions: ['network', 'storage'],
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    const sync = createSync(ctx);
    const loaded = shallowRef(false);
    // live projects sync as soon as the workspace opens: what they say about their sync is true from the start
    const stopWatch = watch(
      () => (ctx.workspace.get() as Workspace).id,
      () =>
        void sync.refresh().then(() => {
          loaded.value = true;
          return syncLive();
        }),
      { immediate: true },
    );

    ctx.ui.registerRoute({ path: '/issue-sync', component: IssueSyncPage, props: { ctx, state }, meta: { hub: 'more' } });
    ctx.ui.registerNavItem({ id: 'page', hub: 'more', label: 'issue-sync.nav', icon: 'repeat', to: '/issue-sync', order: 16 });
    ctx.commands.register({
      id: 'issue-sync.open',
      title: 'issue-sync.nav',
      category: 'app',
      remote: false,
      run: () => ctx.ui.navigate('/issue-sync'),
    });
    for (const provider of PROVIDERS) {
      // an Ovaro before 0.8.0 does not have it yet
      ctx.ui.registerLinkSource?.({
        id: provider,
        prefix: LINK_PREFIX[provider],
        find: (query) =>
          issueOptions(
            ctx.workspace.get() as Workspace,
            state.value.links,
            provider,
            query,
            /^\/projects\/([^/]+)/.exec(ctx.ui.page().path)?.[1],
          ),
        empty: 'issue-sync.linkEmpty',
      });
    }
    ctx.ui.registerProjectView({
      kind: 'repo',
      label: 'issue-sync.tab',
      icon: 'link',
      component: RepoActivity,
      props: { ctx, state },
      order: 95,
      when: ({ source }) => !!source && PROVIDERS.includes(source.app as ProviderId) && !TICKETS_ONLY.includes(source.app),
    });
    // an Ovaro before 0.7.0 does not have it yet
    ctx.ui.registerProjectSource?.({
      id: 'source',
      apps: PROVIDERS,
      to: '/issue-sync',
      connected: (project) => {
        const link = state.value.links.projects[project.id];
        return !!link && state.value.connections.some((c) => c.id === link.connectionId);
      },
      sync: (project) => {
        const link = state.value.links.projects[project.id];
        const syncedAt = link?.syncedAt;
        if (!loaded.value) {
          return { state: 'unknown' };
        }
        if (!link || !state.value.connections.some((c) => c.id === link.connectionId)) {
          return { state: 'disconnected', syncedAt };
        }
        const error = state.value.errors[project.id];
        return !link.live ? { state: 'off', syncedAt } : error ? { state: 'failed', syncedAt, error } : { state: 'on', syncedAt };
      },
      turnOn: (project) => ctx.commands.execute('issue-sync.setLive', { projectId: project.id, live: true }),
    });
    ctx.ui.registerProjectMenuItem({ id: 'sync', label: 'issue-sync.commands.sync', icon: 'repeat', command: 'issue-sync.syncFromMenu' });

    // live projects: every 5 minutes and a moment after changes to tasks (changes close together go as one)
    const syncLive = async () => {
      const links = await sync.loadLinks();
      const ws = ctx.workspace.get() as Workspace;
      for (const projectId of Object.keys(links.projects).filter((id) => links.projects[id]!.live && ws.projects[id])) {
        await ctx.commands.execute('issue-sync.sync', { projectId, quiet: true });
      }
    };
    const timer = useIntervalFn(() => void syncLive(), 5 * 60_000);
    let pending: ReturnType<typeof setTimeout> | undefined;
    const sub = ctx.workspace.on((event) => {
      if (!sync.applying && (event.type.startsWith('task.') || event.type === 'comment.added')) {
        clearTimeout(pending);
        pending = setTimeout(() => void syncLive(), 10_000);
      }
    });
    // instant updates: a webhook signal syncs its project now
    const hooks = createHookListener((projectId) => void ctx.commands.execute('issue-sync.sync', { projectId, quiet: true }));
    const stopHooks = watch(
      () => state.value.links,
      (links) => hooks.update(links),
      { immediate: true },
    );
    stopAll = () => {
      stopHooks();
      hooks.stop();
      timer.pause();
      stopWatch();
      sub.dispose();
      clearTimeout(pending);
    };
  },
  deactivate() {
    stopAll?.();
    stopAll = undefined;
  },
};

function createSync(ctx: PluginContext) {
  const ws = () => ctx.workspace.get() as Workspace;
  const linksKey = () => `links:${ws().id}`;
  const connections = async () => ctx.storage.get<Connection[]>('connections', []);
  const loadLinks = async (): Promise<Links> => {
    const links = { ...emptyLinks(), ...(await ctx.storage.get<Links>(linksKey(), emptyLinks())) };
    // an undone import leaves its link behind: drop links whose project is gone
    for (const id of Object.keys(links.projects).filter((pid) => !ws().projects[pid])) {
      delete links.projects[id];
      links.tasks = Object.fromEntries(Object.entries(links.tasks).filter(([, l]) => l.projectId !== id));
      links.conflicts = links.conflicts.filter((c) => links.tasks[c.taskId]);
    }
    return links;
  };
  const saveLinks = async (links: Links) => {
    // a copy for the page too: a sync goes on changing its own links, which the page would not notice
    const copy = JSON.parse(JSON.stringify(links)) as Links;
    await ctx.storage.set(linksKey(), copy);
    state.value = { ...state.value, links: copy };
  };
  const refresh = async () => {
    const [list, links] = await Promise.all([connections(), loadLinks()]);
    state.value = { ...state.value, connections: list.map(({ token: _t, relay, ...c }) => ({ ...c, relayed: !!relay })), links };
  };
  const connection = async (id: string) => {
    const c = (await connections()).find((x) => x.id === id);
    if (!c) {
      throw new AppError('issue-sync.notConnected', 'This connection is gone; connect the account again');
    }
    return c;
  };
  /** One job at a time: two at once would both see a new task as unsent and create its issue twice. */
  let queue: Promise<unknown> = Promise.resolve();
  const exclusive = <T>(job: () => Promise<T>): Promise<T> => {
    const next = queue.then(job);
    queue = next.catch(() => undefined);
    return next;
  };
  const self = { applying: false, loadLinks, refresh };
  const exec = async <T>(id: string, params: unknown): Promise<T> => {
    self.applying = true;
    try {
      const r = await ctx.commands.execute<T>(id, params);
      if (!r.ok) {
        throw r.error;
      }
      return r.value;
    } finally {
      self.applying = false;
    }
  };

  /** Reads the comments of issues that changed and adds the new ones; sends comments made here (only when live). */
  const syncComments = async (provider: Provider, links: Links, projectId: Id, issues: Issue[], people: Record<string, Id>) => {
    const link = links.projects[projectId]!;
    const work = commentWork(ws(), links, projectId, issues, link.live);
    const seen = new Set(Object.values(links.comments).map((c) => `${c.taskId}:${c.id}`));
    const incoming: IncomingComment[] = [];
    for (const r of work.read) {
      for (const c of await provider.comments(link.repo, r.issue)) {
        if (!seen.has(`${r.taskId}:${c.id}`)) {
          incoming.push({ ...c, taskId: r.taskId });
        }
      }
      links.tasks[r.taskId]!.seenAt = r.issue.updatedAt;
    }
    if (incoming.length) {
      const names = Object.fromEntries(incoming.map((c) => [c.author, c.authorName]));
      const applied = await exec<Applied>('issue-sync.applyIncoming', {
        projectId,
        create: [],
        pull: [],
        comments: incoming,
        names,
        people,
      });
      Object.assign(people, applied.people);
      for (const c of incoming) {
        if (applied.comments[c.id]) {
          links.comments[applied.comments[c.id]!] = { taskId: c.taskId, id: c.id };
        }
      }
    }
    await saveLinks(links);
    for (const s of work.send) {
      const c = await provider.comment(link.repo, s.issue, s.body);
      links.comments[s.storyId] = { taskId: s.taskId, id: c.id };
      await saveLinks(links);
    }
    return incoming.length + work.send.length;
  };

  /** Pulls new and changed issues in, sends changed and new tasks out (only when live). */
  const syncProject = (projectId: Id, prefetched?: Issue[]): Promise<SyncReport> =>
    exclusive(async () => {
      const links = await loadLinks();
      const link = links.projects[projectId];
      if (!link) {
        throw new AppError('issue-sync.notLinked', 'This project is not linked to a repository');
      }
      state.value = { ...state.value, busy: projectId };
      try {
        const provider = providerFor(await connection(link.connectionId));
        const issues = prefetched ?? (await provider.issues(link.repo));
        const people = (links.people[link.connectionId] ??= {});
        // without milestones (no access to them, say) a task's section simply does not go out
        const known: Known = { projectId, people, milestones: await provider.milestones(link.repo).catch(() => []) };
        const plan = planSync(ws(), links, known, issues, link.live);
        if (plan.create.length || plan.pull.length) {
          const names = Object.fromEntries(issues.filter((i) => i.assignee).map((i) => [i.assignee, i.assigneeName ?? i.assignee]));
          const applied = await exec<Applied>('issue-sync.applyIncoming', {
            projectId,
            create: plan.create,
            pull: plan.pull,
            names,
            people,
          });
          Object.assign(people, applied.people);
          for (const issue of plan.create) {
            if (applied.created[issue.key]) {
              links.tasks[applied.created[issue.key]!] = { projectId, key: issue.key, url: issue.url, base: valuesOf(issue) };
            }
          }
        }
        // a task that goes out takes its new base only once it is there: a call that fails is tried again next time
        const goingOut = new Set(plan.push.map((p) => p.taskId));
        for (const [taskId, base] of Object.entries(plan.bases).filter(([id]) => !goingOut.has(id))) {
          links.tasks[taskId]!.base = base;
        }
        plan.unlink.forEach((id) => delete links.tasks[id]);
        links.conflicts = [...links.conflicts.filter((c) => links.tasks[c.taskId]?.projectId !== projectId), ...plan.conflicts];
        await saveLinks(links);
        // an issue the service refuses (a field it requires, say) does not hold up the others; its error shows in the end
        let refused: unknown;
        for (const p of plan.push) {
          try {
            const issue = p.issue ? await provider.update(link.repo, p.issue, p.values) : await provider.create(link.repo, p.values);
            links.tasks[p.taskId] = {
              ...links.tasks[p.taskId],
              projectId,
              key: issue.key,
              url: issue.url,
              base: plan.bases[p.taskId] ?? valuesOf(p.values),
            };
            await saveLinks(links);
          } catch (error) {
            if (!(error instanceof AppError && error.code === 'issue-sync.http')) {
              throw error;
            }
            refused ??= new AppError(error.code, `${p.values.title}: ${error.message}`, error.params);
          }
        }
        const comments = await syncComments(provider, links, projectId, issues, people);
        if (refused) {
          throw refused;
        }
        link.syncedAt = new Date().toISOString();
        await saveLinks(links);
        const { [projectId]: _done, ...errors } = state.value.errors;
        state.value = { ...state.value, errors };
        return {
          created: plan.create.length,
          pulled: plan.pull.length,
          pushed: plan.push.length,
          conflicts: plan.conflicts.length,
          comments,
        };
      } catch (error) {
        state.value = {
          ...state.value,
          errors: { ...state.value.errors, [projectId]: error instanceof Error ? error.message : String(error) },
        };
        throw error;
      } finally {
        state.value = { ...state.value, busy: undefined };
      }
    });

  ctx.commands.register({
    id: 'issue-sync.connect',
    title: 'issue-sync.commands.connect',
    palette: false,
    remote: false,
    description:
      'Adds an account (GitHub, GitLab, Bitbucket, Jira, Redmine, Trello) with its token; checks it by listing the repositories. user is the Jira e-mail or the Trello API key. Jira and Redmine calls go through the Ovaro server (they refuse calls from web pages).',
    params: {
      type: 'object',
      properties: {
        provider: { type: 'string', enum: [...PROVIDERS] },
        url: { type: 'string' },
        user: { type: 'string' },
        token: { type: 'string' },
      },
      required: ['provider', 'token'],
    },
    run: async (p: { provider: ProviderId; url?: string; user?: string; token: string }) => {
      const c: Connection = {
        id: newId(),
        provider: p.provider,
        url: (p.url ?? '').trim().replace(/\/+$/, ''),
        user: (p.user ?? '').trim(),
        token: p.token.trim(),
        ...(RELAYED.includes(p.provider) ? { relay: true } : {}),
      };
      if (p.provider === 'jira' && (!c.url || !c.user)) {
        throw new AppError('issue-sync.jiraNeeds', 'Jira needs the site address and your e-mail');
      }
      if (p.provider === 'redmine' && !c.url) {
        throw new AppError('issue-sync.redmineNeeds', 'Redmine needs the address of your server');
      }
      if (p.provider === 'trello' && !c.user) {
        throw new AppError('issue-sync.trelloNeeds', 'Trello needs your API key');
      }
      const repos = await providerFor(c).repos();
      const before = await connections();
      await ctx.storage.set('connections', [...before, c]);
      // connected again: the projects of an account that is gone go on with this one when it has their repository
      const links = await loadLinks();
      const lost = Object.entries(links.projects).filter(
        ([id, l]) =>
          !before.some((x) => x.id === l.connectionId) &&
          ws().projects[id]?.source?.app === c.provider &&
          repos.some((r) => r.id === l.repo.id && r.url === l.repo.url),
      );
      for (const [, link] of lost) {
        links.people[c.id] ??= { ...links.people[link.connectionId] };
        link.connectionId = c.id;
      }
      if (lost.length) {
        await saveLinks(links);
      }
      await refresh();
      return c.id;
    },
  });
  ctx.commands.register({
    id: 'issue-sync.disconnect',
    title: 'issue-sync.commands.disconnect',
    palette: false,
    remote: false,
    description: 'Removes an account and its token from this device; linked projects stay as they are.',
    params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
    run: async (p: { id: string }) => {
      await ctx.storage.set(
        'connections',
        (await connections()).filter((c) => c.id !== p.id),
      );
      await refresh();
    },
  });
  ctx.commands.register({
    id: 'issue-sync.repos',
    title: 'issue-sync.commands.repos',
    palette: false,
    remote: false,
    description: 'Lists the repositories (Jira or Redmine projects, Trello boards) of an account.',
    params: { type: 'object', properties: { connectionId: { type: 'string' } }, required: ['connectionId'] },
    run: async (p: { connectionId: string }): Promise<Repo[]> => providerFor(await connection(p.connectionId)).repos(),
  });
  ctx.commands.register({
    id: 'issue-sync.import',
    title: 'issue-sync.commands.import',
    palette: false,
    remote: false,
    description:
      'Imports a repository (Jira or Redmine project, Trello board) as a new project: its issues become tasks. live true keeps both sides in sync afterwards; false only imports. Returns the project id.',
    params: {
      type: 'object',
      properties: { connectionId: { type: 'string' }, repo: { type: 'object' }, live: { type: 'boolean' } },
      required: ['connectionId', 'repo', 'live'],
    },
    run: async (p: { connectionId: string; repo: Repo; live: boolean }) => {
      const c = await connection(p.connectionId);
      const links = await loadLinks();
      const existing = Object.entries(links.projects).find(([, l]) => l.connectionId === c.id && l.repo.id === p.repo.id);
      if (existing) {
        throw new AppError('issue-sync.alreadyLinked', 'This repository is already linked', {
          project: ws().projects[existing[0]]?.name ?? '',
        });
      }
      const provider = providerFor(c);
      const [issues, sections] = [await provider.issues(p.repo), await provider.sections?.(p.repo)];
      const projectId = await exec<Id>('issue-sync.createProject', { repo: p.repo, provider: c.provider, live: p.live, sections });
      // the first sync of a new project only brings things in: nothing here is new to send
      links.projects[projectId] = { connectionId: c.id, repo: p.repo, live: p.live };
      await saveLinks(links);
      await syncProject(projectId, issues);
      return projectId;
    },
  });
  ctx.commands.register({
    id: 'issue-sync.sync',
    title: 'issue-sync.commands.sync',
    palette: false,
    remote: false,
    description: 'Syncs a linked project now: new and changed issues come in; when the sync is on, changed and new tasks go out.',
    params: { type: 'object', properties: { projectId: { type: 'string' }, quiet: { type: 'boolean' } }, required: ['projectId'] },
    run: async (p: { projectId: Id; quiet?: boolean }) => {
      try {
        const report = await syncProject(p.projectId);
        if (report.conflicts) {
          ctx.ui.toast({
            kind: 'info',
            text: 'issue-sync.conflictsFound',
            params: { n: report.conflicts },
            action: { label: 'issue-sync.showConflicts', run: () => ctx.ui.navigate('/issue-sync') },
            timeoutMs: 30_000,
          });
        } else if (!p.quiet) {
          ctx.ui.toast({ kind: 'success', text: 'issue-sync.synced', params: { ...report } });
        }
        return report;
      } catch (error) {
        if (p.quiet) {
          return undefined;
        }
        throw error;
      }
    },
  });
  ctx.commands.register({
    id: 'issue-sync.syncAll',
    title: 'issue-sync.commands.syncAll',
    category: 'app',
    remote: false,
    description: 'Syncs every linked project whose sync is on, one after the other. Projects with the sync off stay as they are.',
    run: async () => {
      const links = await loadLinks();
      const ids = Object.keys(links.projects).filter((id) => links.projects[id]!.live && ws().projects[id]);
      const sum: SyncReport = { created: 0, pulled: 0, pushed: 0, conflicts: 0, comments: 0 };
      const failed: string[] = [];
      for (const id of ids) {
        // one project that fails (a removed repository, say) does not stop the others; its error shows at it
        const report = await syncProject(id).catch(() => failed.push(ws().projects[id]?.name ?? id));
        if (typeof report === 'object') {
          (Object.keys(sum) as (keyof SyncReport)[]).forEach((k) => (sum[k] += report[k]));
        }
      }
      if (failed.length) {
        ctx.ui.toast({ kind: 'error', text: 'issue-sync.syncAllFailed', params: { n: failed.length, names: failed.join(', ') } });
      } else if (sum.conflicts) {
        ctx.ui.toast({
          kind: 'info',
          text: 'issue-sync.conflictsFound',
          params: { n: sum.conflicts },
          action: { label: 'issue-sync.showConflicts', run: () => ctx.ui.navigate('/issue-sync') },
          timeoutMs: 30_000,
        });
      } else {
        ctx.ui.toast({ kind: 'success', text: 'issue-sync.synced', params: { ...sum } });
      }
      return { projects: ids.length, failed: failed.length, ...sum };
    },
  });
  ctx.commands.register({
    id: 'issue-sync.syncFromMenu',
    title: 'issue-sync.commands.sync',
    palette: false,
    remote: false,
    run: async (p: { projectId: Id }) => {
      if (!(await loadLinks()).projects[p.projectId]) {
        ctx.ui.navigate('/issue-sync');
        return;
      }
      const r = await ctx.commands.execute('issue-sync.sync', { projectId: p.projectId });
      if (!r.ok) {
        throw r.error;
      }
    },
  });
  ctx.commands.register({
    id: 'issue-sync.setLive',
    title: 'issue-sync.commands.setLive',
    palette: false,
    remote: false,
    description: 'Turns the sync of a linked project on or off. Off: the project stays as it is and nothing goes in or out.',
    params: { type: 'object', properties: { projectId: { type: 'string' }, live: { type: 'boolean' } }, required: ['projectId', 'live'] },
    run: async (p: { projectId: Id; live: boolean }) => {
      const links = await loadLinks();
      const link = links.projects[p.projectId];
      if (!link) {
        throw new AppError('issue-sync.notLinked', 'This project is not linked to a repository');
      }
      link.live = p.live;
      await saveLinks(links);
      await exec('issue-sync.markSource', { projectId: p.projectId, paused: !p.live });
      if (p.live) {
        await ctx.commands.execute('issue-sync.sync', { projectId: p.projectId });
      }
    },
  });
  ctx.commands.register({
    id: 'issue-sync.setHook',
    title: 'issue-sync.commands.setHook',
    palette: false,
    remote: false,
    description:
      "Turns instant updates of a linked project on or off. On: a webhook address on the Ovaro server to add to the repository's settings; returns it.",
    params: {
      type: 'object',
      properties: { projectId: { type: 'string' }, on: { type: 'boolean' } },
      required: ['projectId', 'on'],
    },
    run: async (p: { projectId: Id; on: boolean }) => {
      const links = await loadLinks();
      const link = links.projects[p.projectId];
      if (!link) {
        throw new AppError('issue-sync.notLinked', 'This project is not linked to a repository');
      }
      if (!p.on) {
        delete link.hook;
        await saveLinks(links);
        return undefined;
      }
      link.hook = { url: location.origin, key: newHookKey() };
      await saveLinks(links);
      return hookUrl(link.hook);
    },
  });
  ctx.commands.register({
    id: 'issue-sync.unlink',
    title: 'issue-sync.commands.unlink',
    palette: false,
    remote: false,
    description: 'Unlinks a project from its repository for good; its tasks stay, the issues stay.',
    params: { type: 'object', properties: { projectId: { type: 'string' } }, required: ['projectId'] },
    run: async (p: { projectId: Id }) => {
      const links = await loadLinks();
      delete links.projects[p.projectId];
      links.tasks = Object.fromEntries(Object.entries(links.tasks).filter(([, l]) => l.projectId !== p.projectId));
      links.conflicts = links.conflicts.filter((c) => links.tasks[c.taskId]);
      await saveLinks(links);
      await exec('issue-sync.markSource', { projectId: p.projectId, remove: true });
    },
  });
  ctx.commands.register({
    id: 'issue-sync.resolve',
    title: 'issue-sync.commands.resolve',
    palette: false,
    remote: false,
    description: 'Settles a conflict: keep the task\'s value ("mine") or take the issue\'s ("theirs"); the next sync carries it over.',
    params: {
      type: 'object',
      properties: {
        taskId: { type: 'string' },
        field: { type: 'string', enum: [...FIELDS] },
        take: { type: 'string', enum: ['mine', 'theirs'] },
      },
      required: ['taskId', 'field', 'take'],
    },
    run: async (p: { taskId: Id; field: keyof IssueValues; take: 'mine' | 'theirs' }) => {
      const links = await loadLinks();
      resolve(links, p.taskId, p.field, p.take);
      await saveLinks(links);
      const projectId = links.tasks[p.taskId]?.projectId;
      if (projectId) {
        await ctx.commands.execute('issue-sync.sync', { projectId, quiet: true });
      }
    },
  });
  ctx.commands.register({
    id: 'issue-sync.activity',
    title: 'issue-sync.commands.activity',
    palette: false,
    remote: false,
    description: "Lists the open pull requests (merge requests) and discussions of a linked project's repository.",
    params: { type: 'object', properties: { projectId: { type: 'string' } }, required: ['projectId'] },
    run: async (p: { projectId: Id }) => {
      const link = (await loadLinks()).projects[p.projectId];
      if (!link) {
        throw new AppError('issue-sync.notLinked', 'This project is not linked to a repository');
      }
      return providerFor(await connection(link.connectionId)).activity(link.repo);
    },
  });

  // the workspace changes: one undoable command each
  ctx.commands.register({
    id: 'issue-sync.createProject',
    title: 'issue-sync.commands.import',
    palette: false,
    remote: false,
    undoable: true,
    run: (p: { repo: Repo; provider: ProviderId; live: boolean; sections?: string[] }) =>
      ctx.services.get('workspace').mutate((w) => {
        const id = newId();
        const sectionIds = (p.sections?.length ? p.sections : ['Tickets']).map((name) => {
          const sid = newId();
          w.sections[sid] = { id: sid, projectId: id, name, taskIds: [] };
          return sid;
        });
        w.projects[id] = {
          id,
          kind: 'project',
          name: p.repo.name,
          color: colorAt(Object.keys(w.projects).length),
          icon: 'list',
          ownerId: w.meId,
          memberIds: [w.meId],
          privacy: 'private',
          description: '',
          sectionIds,
          customFieldIds: [],
          views: TICKETS_ONLY.includes(p.provider) ? ['board', 'list'] : ['list', 'board', 'repo'],
          viewConfigs: {},
          archived: false,
          resources: [{ title: p.repo.name, url: p.repo.url }],
          baselines: [],
          source: { app: p.provider, label: PROVIDER_LABEL[p.provider], id: p.repo.id, url: p.repo.url, paused: !p.live },
          createdAt: new Date().toISOString(),
        };
        return id;
      }),
  });
  ctx.commands.register({
    id: 'issue-sync.applyIncoming',
    title: 'issue-sync.commands.sync',
    palette: false,
    remote: false,
    undoable: true,
    run: (p: {
      projectId: Id;
      create: Issue[];
      pull: { taskId: Id; values: Partial<IssueValues> }[];
      comments?: IncomingComment[];
      names?: Record<string, string>;
      people: Record<string, Id>;
    }) =>
      ctx.services
        .get('workspace')
        .mutate((w) => applyIncoming(w, p.projectId, p, { people: p.people }, { newId, now: () => new Date().toISOString(), colorAt })),
  });
  ctx.commands.register({
    id: 'issue-sync.markSource',
    title: 'issue-sync.commands.setLive',
    palette: false,
    remote: false,
    undoable: true,
    run: (p: { projectId: Id; paused?: boolean; remove?: boolean }) =>
      ctx.services.get('workspace').mutate((w) => {
        const project = w.projects[p.projectId];
        if (project?.source) {
          if (p.remove) {
            delete project.source;
          } else {
            project.source.paused = !!p.paused;
          }
        }
      }),
  });

  return self;
}

export default issueSyncPlugin;
