import { useIntervalFn } from '@vueuse/core';
import { shallowRef, watch } from 'vue';
import { AppError, type Plugin, type Workspace } from '@/plugin-api';
import { createApi } from './api';
import de from './i18n/de.json';
import en from './i18n/en.json';
import { isMergeable } from './merge';
import { syncIsOn } from './plan';
import { isBackup, readBackup, type AsanaBackup } from './restore';
import { addReport, createSync, emptyReport, type SyncReport } from './sync';
import type { Links } from './types';
import pkg from '../package.json';

/** What the page shows while a sync runs and after it. */
export const status = shallowRef<{
  busy: boolean;
  projectId?: string;
  progress?: number;
  step?: string;
  report?: SyncReport;
  error?: string;
}>({ busy: false });

let stop: (() => void) | undefined;

/**
 * Asana sync (MASTERPLAN 6, importers): connects Ovaro with an Asana account through a personal access token and
 * keeps projects in step – mirror a project into Ovaro (sections, tasks, all levels of subtasks, comments, tags, custom
 * fields, people), send what changed here back (new tasks and subtasks, edits, moves, completions, comments) and pull
 * again; per project on demand or automatically. Ovaro drives everything; nothing in Asana changes without an
 * explicit sync or publish of that project. The token stays on this computer.
 */
export const asanaSyncPlugin: Plugin = {
  manifest: {
    id: 'asana-sync',
    name: 'asana-sync.name',
    description: 'asana-sync.description',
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
    // what the projects say about their sync; nothing until it is loaded
    const info = shallowRef<{ token: boolean; links: Links }>();
    const refresh = async () => {
      const [c, links] = await Promise.all([sync.connection(), sync.loadLinks()]);
      info.value = { token: !!c.token, links };
    };
    /** Why the last try did not get through, by project; under '*' what stops them all (no network, a refused token). */
    const failed = shallowRef<Record<string, string>>({});
    const note = (projectIds: string[], error?: unknown) => {
      const next = { ...failed.value };
      ['*', ...projectIds].forEach((id) => delete next[id]);
      if (error) {
        const app = error instanceof AppError ? error : undefined;
        const text = app ? ctx.i18n.t(`errors.${app.code}`, app.params) : String(error);
        const all = ['asana-sync.offline', 'asana-sync.unauthorized'].includes(app?.code ?? '');
        (all ? ['*'] : projectIds).forEach((id) => (next[id] = text));
      }
      failed.value = next;
    };
    const stopWatch = watch([() => (ctx.workspace.get() as Workspace).id, () => status.value.busy], () => void refresh(), {
      immediate: true,
    });
    // an Ovaro before 0.7.0 does not have it yet
    ctx.ui.registerProjectSource?.({
      id: 'source',
      apps: ['asana'],
      to: '/asana-sync',
      connected: (project) => !!info.value?.token && !!info.value.links.projects[project.id],
      sync: (project) => {
        if (!info.value) {
          return { state: 'unknown' };
        }
        const { token, links } = info.value;
        const syncedAt = links.syncedAt[project.id];
        if (!token || !links.projects[project.id]) {
          return { state: 'disconnected', syncedAt };
        }
        if (!syncIsOn(ctx.workspace.get() as Workspace, links, project.id)) {
          return { state: 'off', syncedAt };
        }
        const error = failed.value['*'] ?? failed.value[project.id];
        return error ? { state: 'failed', syncedAt, error } : { state: 'on', syncedAt };
      },
      turnOn: (project) => ctx.commands.execute('asana-sync.setAuto', { projectId: project.id, on: true }),
      deletesOriginal: true,
    });
    // a backup ("Download all projects") opens again under Import: its projects come in connected with Asana again
    const formats = ctx.services.get('formats');
    formats.register({
      id: 'asana-backup',
      name: 'asana-sync.backupFormat',
      extensions: ['json'],
      scopes: [],
      sniff: isBackup,
      read: async (file, ws) => {
        const links = await sync.loadLinks();
        const linked = new Set(Object.entries(links.projects).flatMap(([id, gid]) => (ws.projects[id] ? [gid] : [])));
        const backup = readBackup(JSON.parse(formats.text(file)) as AsanaBackup, ws, linked);
        return {
          ...backup.result,
          imported: async () => {
            await sync.mergeLinks(backup.links);
            // the backup has no favourites: Asana's stars come straight from Asana, when connected
            await sync.importFavorites().catch(() => 0);
            await refresh();
          },
        };
      },
    });
    const run = async (projectId: string | undefined, job: () => Promise<SyncReport>) => {
      status.value = { busy: true, projectId };
      try {
        const report = await job();
        note(projectId ? [projectId] : []);
        status.value = { busy: false, projectId: projectId ?? report.pulled?.projectId, report };
        return report;
      } catch (error) {
        note(projectId ? [projectId] : [], error);
        status.value = { busy: false, projectId, error: error instanceof Error ? error.message : String(error) };
        throw error;
      }
    };
    const progress = (projectId?: string) => (n: number) => (status.value = { ...status.value, busy: true, projectId, progress: n });

    ctx.commands.register({
      id: 'asana-sync.connect',
      title: 'asana-sync.commands.connect',
      palette: false,
      remote: false,
      description: 'Connects with Asana using a personal access token (kept on this computer).',
      params: { type: 'object', properties: { token: { type: 'string' } }, required: ['token'] },
      run: async (p: { token: string }) => {
        const token = p.token?.trim();
        if (!token) {
          throw new AppError('asana-sync.noToken', 'Paste a personal access token');
        }
        const me = await createApi(token).me();
        const old = await sync.connection();
        await sync.saveConnection({
          ...old,
          token,
          user: { gid: me.gid, name: me.name, email: me.email },
          workspaces: me.workspaces,
          workspaceGid:
            old.workspaceGid && me.workspaces.some((w) => w.gid === old.workspaceGid) ? old.workspaceGid : me.workspaces[0]?.gid,
        });
        await refresh();
        return { name: me.name, workspaces: me.workspaces.map((w) => w.name) };
      },
    });
    ctx.commands.register({
      id: 'asana-sync.disconnect',
      title: 'asana-sync.commands.disconnect',
      category: 'app',
      remote: false,
      description: 'Forgets the Asana token on this computer (links to projects stay).',
      run: async () => {
        const c = await sync.connection();
        await sync.saveConnection({ ...c, token: '', user: undefined });
        await refresh();
      },
    });
    ctx.commands.register({
      id: 'asana-sync.setOptions',
      title: 'asana-sync.commands.setOptions',
      palette: false,
      remote: false,
      params: {
        type: 'object',
        properties: { workspaceGid: { type: 'string' }, withComments: { type: 'boolean' }, livePush: { type: 'boolean' } },
      },
      run: async (p: { workspaceGid?: string; withComments?: boolean; livePush?: boolean }) => {
        const c = await sync.connection();
        await sync.saveConnection({
          ...c,
          ...(p.workspaceGid ? { workspaceGid: p.workspaceGid } : {}),
          ...(p.withComments !== undefined ? { withComments: p.withComments } : {}),
          ...(p.livePush !== undefined ? { livePush: p.livePush } : {}),
        });
      },
    });
    ctx.commands.register({
      id: 'asana-sync.remoteProjects',
      title: 'asana-sync.commands.remoteProjects',
      palette: false,
      readOnly: true,
      description: 'The projects of the chosen Asana workspace: gid, name, and the Ovaro project it is linked to.',
      run: async () => {
        const c = await sync.connection();
        if (!c.workspaceGid) {
          throw new AppError('asana-sync.noWorkspace', 'Choose an Asana workspace first');
        }
        const client = await sync.api();
        const [projects, links] = await Promise.all([client.projects(c.workspaceGid), sync.loadLinks()]);
        const linked = Object.fromEntries(Object.entries(links.projects).map(([id, gid]) => [gid, id]));
        const ws = ctx.workspace.get() as Workspace;
        return projects.map((p) => ({
          gid: p.gid,
          name: p.name,
          color: p.color,
          projectId: linked[p.gid] && ws.projects[linked[p.gid]!] ? linked[p.gid] : undefined,
          syncedAt: links.syncedAt[linked[p.gid] ?? ''],
        }));
      },
    });
    ctx.commands.register({
      id: 'asana-sync.importFavorites',
      title: 'asana-sync.commands.importFavorites',
      palette: false,
      description: 'Stars the mirrored projects that are starred (favourites) in Asana. Only adds; returns how many.',
      run: () => sync.importFavorites(),
    });
    ctx.commands.register({
      id: 'asana-sync.pull',
      title: 'asana-sync.commands.pull',
      palette: false,
      description:
        'Mirrors an Asana project (by gid) into Ovaro or brings its changes over. auto (first mirror only): true keeps it syncing by itself afterwards, false leaves it as imported. Returns the Ovaro project id.',
      params: {
        type: 'object',
        properties: { gid: { type: 'string', description: 'Asana project gid' }, auto: { type: 'boolean' } },
        required: ['gid'],
      },
      run: async (p: { gid: string; auto?: boolean }) => {
        const wasLinked = Object.values((await sync.loadLinks()).projects).includes(p.gid);
        const projectId = (await run(undefined, () => sync.pullProject(p.gid, progress()))).pulled?.projectId;
        if (projectId && !wasLinked && p.auto !== undefined) {
          await setAuto(projectId, p.auto);
        }
        return projectId;
      },
    });
    /** On: syncs by itself and sends changes at once. Off: stays as it is, nothing goes in or out by itself. */
    const setAuto = async (projectId: string, on: boolean) => {
      await sync.setAuto(projectId, on);
      await ctx.commands.execute('asana-sync.markPaused', { projectId, paused: !on });
      await refresh();
    };
    ctx.commands.register({
      id: 'asana-sync.sync',
      title: 'asana-sync.commands.sync',
      palette: false,
      description: 'Syncs a linked Ovaro project with Asana: pulls changes, then pushes what changed here.',
      params: { type: 'object', properties: { projectId: { type: 'string' }, id: { type: 'string' } } },
      run: (p: { projectId?: string; id?: string }) => {
        const projectId = p.projectId ?? p.id ?? '';
        return run(projectId, () => sync.syncProject(projectId, progress(projectId)));
      },
    });
    ctx.commands.register({
      id: 'asana-sync.publish',
      title: 'asana-sync.commands.publish',
      palette: false,
      description: 'Creates an Ovaro project in the chosen Asana workspace and sends all its tasks there; afterwards both stay in sync.',
      params: { type: 'object', properties: { projectId: { type: 'string' } }, required: ['projectId'] },
      run: async (p: { projectId: string }) => {
        const report = await run(p.projectId, () => sync.publishProject(p.projectId));
        await setAuto(p.projectId, true);
        return report;
      },
    });
    ctx.commands.register({
      id: 'asana-sync.setAuto',
      title: 'asana-sync.commands.setAuto',
      palette: false,
      remote: false,
      description: 'Switches the sync of a linked project on (it syncs right away) or off.',
      params: { type: 'object', properties: { projectId: { type: 'string' }, on: { type: 'boolean' } }, required: ['projectId', 'on'] },
      run: async (p: { projectId: string; on: boolean }) => {
        await setAuto(p.projectId, p.on);
        if (p.on) {
          void ctx.commands.execute('asana-sync.sync', { projectId: p.projectId });
        }
      },
    });
    ctx.commands.register({
      id: 'asana-sync.syncAll',
      title: 'asana-sync.commands.syncAll',
      category: 'app',
      remote: false,
      description:
        'Syncs every linked project whose sync is not switched off and mirrors the Asana projects not here yet (auto: whether those, and linked ones never switched on or off, keep syncing). Projects with the sync off stay as they are.',
      params: { type: 'object', properties: { auto: { type: 'boolean' } } },
      run: async (p: { auto?: boolean }) => {
        const c = await sync.connection();
        if (!c.workspaceGid) {
          throw new AppError('asana-sync.noWorkspace', 'Choose an Asana workspace first');
        }
        const client = await sync.api();
        const [remote, links] = await Promise.all([client.projects(c.workspaceGid), sync.loadLinks()]);
        const ws = ctx.workspace.get() as Workspace;
        const linked = Object.fromEntries(Object.entries(links.projects).map(([id, gid]) => [gid, id]));
        const jobs = remote.filter((r) => {
          const id = linked[r.gid];
          return !id || !ws.projects[id] || !ws.projects[id].source?.paused;
        });
        let sum = emptyReport();
        try {
          for (const [i, r] of jobs.entries()) {
            const id = linked[r.gid] && ws.projects[linked[r.gid]!] ? linked[r.gid] : undefined;
            const step = ctx.i18n.t('asana-sync.syncAllProgress', { done: i + 1, total: jobs.length, name: r.name });
            status.value = { busy: true, step };
            const report = id ? await sync.syncProject(id) : await sync.pullProject(r.gid);
            sum = addReport(sum, report);
            // new here, or from a restored backup: nobody has said yet whether it keeps syncing
            const projectId = id ?? report.pulled?.projectId;
            if (projectId && p.auto !== undefined && links.auto[projectId] === undefined) {
              await setAuto(projectId, p.auto);
            }
          }
          note(jobs.flatMap((r) => linked[r.gid] ?? []));
          status.value = { busy: false, report: sum };
          return { projects: jobs.length, conflicts: sum.conflicts };
        } catch (error) {
          note([], error);
          status.value = { busy: false, error: error instanceof Error ? error.message : String(error) };
          throw error;
        }
      },
    });
    ctx.commands.register({
      id: 'asana-sync.conflicts',
      title: 'asana-sync.commands.conflicts',
      palette: false,
      readOnly: true,
      description:
        'Open sync conflicts: things changed in Ovaro and in Asana differently since the last sync (nothing was overwritten); `kept`: the user keeps it in Ovaro only, `ignored`: and does not want to be asked again. Each has the id, key, both values as text and when each side changed.',
      run: () => sync.conflicts(),
    });
    ctx.commands.register({
      id: 'asana-sync.resolve',
      title: 'asana-sync.commands.resolve',
      palette: false,
      description:
        'Settles a sync conflict: keep "here" keeps the value here in Ovaro only (nothing is sent; it can be synced later), "ignore" does the same and never asks again, "ovaro" sends the value here to Asana, "asana" takes the value in Asana, "merge" puts `value` (both merged, as asana-sync.conflicts offers it: text, or a list of gids) on both sides. After the last three the project is synced.',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          key: { type: 'string' },
          keep: { type: 'string', enum: ['here', 'ignore', 'ovaro', 'asana', 'merge'] },
          value: {},
        },
        required: ['id', 'key', 'keep'],
      },
      run: async (p: { id: string; key: string; keep: 'here' | 'ignore' | 'ovaro' | 'asana' | 'merge'; value?: unknown }) => {
        if (!['here', 'ignore', 'ovaro', 'asana', 'merge'].includes(p.keep)) {
          throw new AppError('command.failed', 'keep must be "here", "ignore", "ovaro", "asana" or "merge"');
        }
        if (p.keep === 'here' || p.keep === 'ignore') {
          await sync.resolve(p.id, p.key, p.keep);
          return;
        }
        if (p.keep === 'merge' && !isMergeable(p.key)) {
          throw new AppError('command.failed', `${p.key} cannot be merged; keep "ovaro" or "asana"`);
        }
        await run(undefined, async () => (await sync.resolve(p.id, p.key, p.keep, p.value)) ?? emptyReport());
      },
    });
    ctx.commands.register({ id: 'asana-sync.open', title: 'asana-sync.name', category: 'app', run: () => ctx.ui.navigate('/asana-sync') });
    ctx.commands.register({
      id: 'asana-sync.backup',
      title: 'asana-sync.commands.backup',
      category: 'app',
      remote: false,
      readOnly: true,
      description: 'Downloads all projects of the chosen Asana workspace (sections, tasks, subtasks, comments) as one JSON file.',
      run: async () => {
        status.value = { busy: true, step: '' };
        try {
          const backup = await sync.backupAll(
            (done, total, name) => (status.value = { busy: true, step: ctx.i18n.t('asana-sync.backupProgress', { done, total, name }) }),
          );
          const url = URL.createObjectURL(backup.file);
          const a = document.createElement('a');
          a.href = url;
          a.download = backup.name;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 2000);
          status.value = {
            busy: false,
            step: ctx.i18n.t('asana-sync.backupDone', { projects: backup.projects, tasks: backup.tasks, name: backup.name }),
          };
          return { file: backup.name, projects: backup.projects, tasks: backup.tasks };
        } catch (error) {
          status.value = { busy: false, error: error instanceof Error ? error.message : String(error) };
          throw error;
        }
      },
    });
    ctx.commands.register({
      id: 'asana-sync.openProject',
      title: 'asana-sync.commands.syncProject',
      palette: false,
      remote: false,
      run: async (p: { id?: string; projectId?: string }) => {
        const projectId = p.projectId ?? p.id ?? '';
        const links = await sync.loadLinks();
        await (links.projects[projectId] ? ctx.commands.execute('asana-sync.sync', { projectId }) : ctx.ui.navigate('/asana-sync'));
      },
    });

    ctx.ui.registerRoute({ path: '/asana-sync', component: () => import('./SyncPage.vue'), props: { ctx, status }, meta: { hub: 'more' } });
    ctx.ui.registerNavItem({ id: 'page', hub: 'more', label: 'asana-sync.name', icon: 'repeat', to: '/asana-sync', order: 15 });
    ctx.ui.registerProjectMenuItem({
      id: 'sync',
      label: 'asana-sync.commands.syncProject',
      icon: 'repeat',
      command: 'asana-sync.openProject',
    });
    ctx.help.registerFaq({ id: 'asana-sync.token', question: 'asana-sync.faq.token.question', answer: 'asana-sync.faq.token.answer' });

    // automatic sync: linked projects marked "auto", every 3 minutes and shortly after changes to their tasks
    let pending: ReturnType<typeof setTimeout> | undefined;
    const autoSync = async () => {
      if (status.value.busy) {
        return;
      }
      const [links, c] = await Promise.all([sync.loadLinks(), sync.connection()]);
      if (!c.token) {
        return;
      }
      const ws = ctx.workspace.get() as Workspace;
      for (const projectId of Object.keys(links.auto).filter((id) => links.auto[id] && ws.projects[id])) {
        await ctx.commands.execute('asana-sync.sync', { projectId });
      }
    };
    const timer = useIntervalFn(() => void autoSync(), 3 * 60_000);
    // and as soon as the workspace opens: what the projects say about their sync is true from the start
    const stopFirst = watch(
      () => (ctx.workspace.get() as Workspace).id,
      () => void autoSync(),
      { immediate: true },
    );

    // live push: every change to a linked project goes to Asana a moment later (changes close together go as one)
    const dirty = new Set<string>();
    let livePending: ReturnType<typeof setTimeout> | undefined;
    const projectsOf = (taskId: string): string[] => {
      const ws = ctx.workspace.get() as Workspace;
      let task = ws.tasks[taskId];
      while (task?.parentId && ws.tasks[task.parentId]) {
        task = ws.tasks[task.parentId];
      }
      return task?.memberships.map((m) => m.projectId) ?? [];
    };
    const livePush = async () => {
      if (status.value.busy) {
        livePending = setTimeout(() => void livePush(), 2000);
        return;
      }
      const c = await sync.connection();
      const projectIds = [...dirty];
      dirty.clear();
      if (!c.token || !c.livePush) {
        return;
      }
      status.value = { busy: true, step: ctx.i18n.t('asana-sync.livePushing') };
      try {
        // clears no failure: it may have had nothing to send, so it proves no connection – the next sync does
        const report = await sync.pushLive(projectIds);
        status.value = { busy: false, step: '' };
        if (report.conflicts) {
          ctx.ui.toast({
            kind: 'info',
            text: 'asana-sync.conflictsFound',
            params: { n: report.conflicts },
            action: { label: 'asana-sync.showConflicts', run: () => ctx.ui.navigate('/asana-sync') },
            timeoutMs: 30_000,
          });
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        note(projectIds, error);
        status.value = { busy: false, error: message };
        ctx.ui.toast({ kind: 'error', text: 'asana-sync.livePushFailed', params: { error: message } });
      }
    };
    // a deleted task can be brought back for 30 seconds: its deletion goes to Asana after that
    let deletion: ReturnType<typeof setTimeout> | undefined;
    const sub = ctx.workspace.on((event) => {
      if (event.type === 'project.deleted') {
        void sync.recordRemoved(event.projectId, { original: event.original, taskIds: event.taskIds, sectionIds: event.sectionIds });
      }
      if (event.type === 'task.deleted' || event.type === 'project.deleted') {
        clearTimeout(deletion);
        deletion = setTimeout(() => void livePush(), 31_000);
      }
      // deleted tasks and sections need no list: the push finds every linked thing that is gone here
      if (event.type !== 'task.deleted' && 'taskId' in event && event.taskId) {
        projectsOf(event.taskId).forEach((id) => dirty.add(id));
      }
      if (
        event.type === 'task.moved' ||
        event.type === 'task.addedToProject' ||
        event.type === 'project.updated' ||
        event.type === 'section.updated'
      ) {
        dirty.add(event.projectId);
      }
      if (event.type.startsWith('task.') || event.type === 'comment.added') {
        clearTimeout(pending);
        pending = setTimeout(() => void autoSync(), 15_000);
      }
      clearTimeout(livePending);
      livePending = setTimeout(() => void livePush(), 1200);
    });
    // links from before names were kept: today's names count as synced, so a rename from now on is noticed
    void sync.rememberAllNames().catch(() => undefined);
    stop = () => {
      stopWatch();
      stopFirst();
      timer.pause();
      sub.dispose();
      clearTimeout(pending);
      clearTimeout(livePending);
      clearTimeout(deletion);
    };
  },
  deactivate() {
    stop?.();
    stop = undefined;
  },
};

export default asanaSyncPlugin;
