import { AppError } from '@/plugin-api';
import type {
  AsanaAttachment,
  AsanaCustomFieldValue,
  AsanaProject,
  AsanaSection,
  AsanaStory,
  AsanaTask,
  AsanaUser,
  Gid,
  RemoteProject,
} from './types';

const BASE = 'https://app.asana.com/api/1.0';

/** Asana returns only the gid unless the fields are named (dot paths). */
export const TASK_FIELDS = [
  'name',
  'notes',
  'html_notes',
  'dependencies',
  'dependents',
  'completed',
  'completed_at',
  'due_on',
  'start_on',
  'assignee.name',
  'assignee.email',
  'memberships.project',
  'memberships.section.name',
  'parent',
  'tags.name',
  'tags.color',
  'followers.name',
  'followers.email',
  'num_subtasks',
  'resource_subtype',
  'approval_status',
  'custom_fields.name',
  'custom_fields.resource_subtype',
  'custom_fields.type',
  'custom_fields.display_value',
  'custom_fields.text_value',
  'custom_fields.number_value',
  'custom_fields.enum_value.name',
  'custom_fields.enum_value.color',
  'custom_fields.multi_enum_values.name',
  'custom_fields.multi_enum_values.color',
  'custom_fields.date_value',
  'custom_fields.people_value.name',
  'custom_fields.people_value.email',
  'custom_fields.enum_options.name',
  'custom_fields.enum_options.color',
  'custom_fields.enum_options.enabled',
  'custom_fields.precision',
  'created_at',
  'modified_at',
  'created_by',
  'num_likes',
  'liked',
].join(',');

/**
 * A small client of the Asana REST API with a personal access token. The API allows browser requests (CORS), so it
 * talks to Asana directly – the token never leaves this computer except to Asana. Lists follow `next_page`.
 * Errors come back as `AppError('asana-sync.http')` with the status and Asana's message.
 */
export function createApi(token: string, fetchFn: typeof fetch = (...a) => fetch(...a)) {
  const call = async <T>(
    method: string,
    path: string,
    query: Record<string, string> = {},
    body?: unknown,
    form?: FormData,
  ): Promise<{ data: T; next_page?: { offset: string } | null }> => {
    const url = new URL(BASE + path);
    for (const [k, v] of Object.entries(query)) {
      url.searchParams.set(k, v);
    }
    let response: Response;
    // Asana answers 429 when too many requests come at once: wait as long as it says, then try again
    for (let attempt = 0; ; attempt++) {
      try {
        response = await fetchFn(url.toString(), {
          method,
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
            ...(body ? { 'Content-Type': 'application/json' } : {}),
          },
          // a file goes as multipart form data (the browser sets its content type)
          body: form ?? (body ? JSON.stringify({ data: body }) : undefined),
        });
      } catch (error) {
        throw new AppError('asana-sync.offline', 'Asana is not reachable', {
          detail: error instanceof Error ? error.message : String(error),
        });
      }
      if (response.status !== 429 || attempt >= 6) {
        break;
      }
      const seconds = Number(response.headers.get('Retry-After')) || 2 ** attempt;
      await new Promise((resolve) => setTimeout(resolve, Math.min(seconds, 60) * 1000));
    }
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      let message = text.slice(0, 300);
      try {
        message = (JSON.parse(text) as { errors?: { message: string }[] }).errors?.map((e) => e.message).join('; ') ?? message;
      } catch {
        // not JSON
      }
      throw new AppError(response.status === 401 ? 'asana-sync.unauthorized' : 'asana-sync.http', message, {
        status: response.status,
        detail: message,
      });
    }
    return (await response.json()) as { data: T; next_page?: { offset: string } | null };
  };
  const list = async <T>(path: string, query: Record<string, string> = {}): Promise<T[]> => {
    const out: T[] = [];
    let offset: string | undefined;
    for (let page = 0; page < 200; page++) {
      const r = await call<T[]>('GET', path, { limit: '100', ...query, ...(offset ? { offset } : {}) });
      out.push(...r.data);
      offset = r.next_page?.offset;
      if (!offset) {
        break;
      }
    }
    return out;
  };
  return {
    me: async () =>
      (
        await call<AsanaUser & { workspaces: { gid: Gid; name: string }[] }>('GET', '/users/me', {
          opt_fields: 'name,email,workspaces.name',
        })
      ).data,
    projects: (workspace: Gid) => list<AsanaProject>('/projects', { workspace, archived: 'false', opt_fields: 'name,color,archived' }),
    /** The projects the user starred in Asana, in their sidebar order. */
    favorites: (workspace: Gid) =>
      list<{ gid: Gid; name: string }>('/users/me/favorites', { resource_type: 'project', workspace, opt_fields: 'name' }),
    project: async (gid: Gid) =>
      (await call<AsanaProject>('GET', `/projects/${gid}`, { opt_fields: 'name,color,notes,archived,due_on,start_on,workspace' })).data,
    /** Custom field definitions of a project (premium fields too, when Asana gives them). */
    fieldSettings: (project: Gid) =>
      list<{ custom_field: AsanaCustomFieldValue; is_important?: boolean }>(`/projects/${project}/custom_field_settings`, {
        opt_fields:
          'custom_field.name,custom_field.resource_subtype,custom_field.type,custom_field.description,custom_field.precision,custom_field.enum_options.name,custom_field.enum_options.color,custom_field.enum_options.enabled,is_important',
      }),
    workspaceFields: (workspace: Gid) =>
      list<AsanaCustomFieldValue>(`/workspaces/${workspace}/custom_fields`, {
        opt_fields: 'name,resource_subtype,type,description,precision,enum_options.name,enum_options.color,enum_options.enabled',
      }),
    tags: (workspace: Gid) =>
      list<{ gid: Gid; name: string; color?: string; notes?: string }>(`/workspaces/${workspace}/tags`, { opt_fields: 'name,color,notes' }),
    sections: (project: Gid) => list<AsanaSection>(`/projects/${project}/sections`, { opt_fields: 'name' }),
    tasks: (project: Gid) => list<AsanaTask>(`/projects/${project}/tasks`, { opt_fields: TASK_FIELDS }),
    subtasks: (task: Gid) => list<AsanaTask>(`/tasks/${task}/subtasks`, { opt_fields: TASK_FIELDS }),
    stories: (task: Gid) =>
      list<AsanaStory>(`/tasks/${task}/stories`, { opt_fields: 'type,resource_subtype,text,created_at,created_by.name,created_by.email' }),
    exists: async (task: Gid) => {
      try {
        await call('GET', `/tasks/${task}`, { opt_fields: 'name' });
        return true;
      } catch (error) {
        if (error instanceof AppError && error.params.status === 404) {
          return false;
        }
        throw error;
      }
    },
    /** One task as it is in Asana now (undefined when it is gone), to compare right before a change is sent. */
    task: async (gid: Gid): Promise<AsanaTask | undefined> => {
      try {
        return (await call<AsanaTask>('GET', `/tasks/${gid}`, { opt_fields: TASK_FIELDS })).data;
      } catch (error) {
        if (error instanceof AppError && error.params.status === 404) {
          return undefined;
        }
        throw error;
      }
    },
    section: async (gid: Gid) => (await call<AsanaSection>('GET', `/sections/${gid}`, { opt_fields: 'name' })).data,
    /** Whether a section has no tasks left (Asana only deletes empty sections); a section that is gone counts as empty. */
    sectionIsEmpty: async (gid: Gid) => {
      try {
        return !(await call<unknown[]>('GET', `/sections/${gid}/tasks`, { limit: '1', opt_fields: 'name' })).data.length;
      } catch (error) {
        if (error instanceof AppError && error.params.status === 404) {
          return true;
        }
        throw error;
      }
    },
    deleteSection: async (gid: Gid) => {
      try {
        await call('DELETE', `/sections/${gid}`);
      } catch (error) {
        if (!(error instanceof AppError && error.params.status === 404)) {
          throw error;
        }
      }
    },
    /** Moves a task under a parent (null: none), optionally before or after one of its subtasks. */
    setParent: async (task: Gid, parent: Gid | null, at: { insert_before?: Gid; insert_after?: Gid } = {}) =>
      void (await call('POST', `/tasks/${task}/setParent`, {}, { parent, ...at })),
    addProject: async (task: Gid, project: Gid, section?: Gid) =>
      void (await call('POST', `/tasks/${task}/addProject`, {}, { project, ...(section ? { section } : {}) })),
    createTag: async (workspace: Gid, name: string) => (await call<{ gid: Gid }>('POST', '/tags', {}, { workspace, name })).data,
    addDependencies: async (task: Gid, dependencies: Gid[]) =>
      void (await call('POST', `/tasks/${task}/addDependencies`, {}, { dependencies })),
    removeDependencies: async (task: Gid, dependencies: Gid[]) =>
      void (await call('POST', `/tasks/${task}/removeDependencies`, {}, { dependencies })),
    /** The tasks of a section in Asana's order (gids). */
    sectionTaskGids: async (section: Gid) =>
      (await list<{ gid: Gid }>(`/sections/${section}/tasks`, { opt_fields: 'name' })).map((t) => t.gid),
    /** Puts a task into a section before or after another task. */
    placeTask: async (section: Gid, task: Gid, at: { insert_before?: Gid; insert_after?: Gid }) =>
      void (await call('POST', `/sections/${section}/addTask`, {}, { task, ...at })),
    /** Moves a section of a project before or after another one. */
    placeSection: async (project: Gid, section: Gid, at: { before_section?: Gid; after_section?: Gid }) =>
      void (await call('POST', `/projects/${project}/sections/insert`, {}, { section, ...at })),
    addFollowers: async (task: Gid, followers: Gid[]) => void (await call('POST', `/tasks/${task}/addFollowers`, {}, { followers })),
    removeFollowers: async (task: Gid, followers: Gid[]) => void (await call('POST', `/tasks/${task}/removeFollowers`, {}, { followers })),
    deleteComment: async (story: Gid) => {
      try {
        await call('DELETE', `/stories/${story}`);
      } catch (error) {
        if (!(error instanceof AppError && error.params.status === 404)) {
          throw error;
        }
      }
    },
    /** A new custom field in the workspace (Asana may refuse it on a free plan). */
    createField: async (
      workspace: Gid,
      data: { name: string; resource_subtype: string; enum_options?: { name: string; color?: string }[]; precision?: number },
    ) =>
      (await call<AsanaCustomFieldValue>('POST', '/custom_fields', { opt_fields: 'name,enum_options.name' }, { workspace, ...data })).data,
    addFieldToProject: async (project: Gid, field: Gid) =>
      void (await call('POST', `/projects/${project}/addCustomFieldSetting`, {}, { custom_field: field })),
    createOption: async (field: Gid, data: { name: string; color?: string }) =>
      (await call<{ gid: Gid; name: string }>('POST', `/custom_fields/${field}/enum_options`, {}, data)).data,
    attachments: (task: Gid) =>
      list<AsanaAttachment>(`/tasks/${task}/attachments`, { opt_fields: 'name,resource_subtype,permanent_url,view_url' }),
    /** Attaches a link or a file to a task. */
    attach: async (task: Gid, item: { name: string; url?: string; file?: Blob }) => {
      const form = new FormData();
      form.append('parent', task);
      form.append('name', item.name);
      if (item.file) {
        form.append('file', item.file, item.name);
      } else {
        form.append('resource_subtype', 'external');
        form.append('url', item.url ?? '');
      }
      return (await call<AsanaAttachment>('POST', '/attachments', {}, undefined, form)).data;
    },
    deleteAttachment: async (gid: Gid) => {
      try {
        await call('DELETE', `/attachments/${gid}`);
      } catch (error) {
        if (!(error instanceof AppError && error.params.status === 404)) {
          throw error;
        }
      }
    },
    addTag: async (task: Gid, tag: Gid) => void (await call('POST', `/tasks/${task}/addTag`, {}, { tag })),
    removeTag: async (task: Gid, tag: Gid) => void (await call('POST', `/tasks/${task}/removeTag`, {}, { tag })),
    createProject: async (workspace: Gid, name: string, color?: string) =>
      (await call<AsanaProject>('POST', '/projects', {}, { workspace, name, ...(color ? { color } : {}) })).data,
    createSection: async (project: Gid, name: string) =>
      (await call<AsanaSection>('POST', `/projects/${project}/sections`, {}, { name })).data,
    renameProject: async (project: Gid, name: string) => void (await call('PUT', `/projects/${project}`, {}, { name })),
    updateProject: async (project: Gid, data: { color?: string; notes?: string }) =>
      void (await call('PUT', `/projects/${project}`, {}, data)),
    editComment: async (story: Gid, text: string) => void (await call('PUT', `/stories/${story}`, {}, { text })),
    deleteProject: async (project: Gid) => {
      try {
        await call('DELETE', `/projects/${project}`);
      } catch (error) {
        // already gone in Asana: nothing to do
        if (!(error instanceof AppError && error.params.status === 404)) {
          throw error;
        }
      }
    },
    deleteTask: async (task: Gid) => {
      try {
        await call('DELETE', `/tasks/${task}`);
      } catch (error) {
        // already gone in Asana: nothing to do
        if (!(error instanceof AppError && error.params.status === 404)) {
          throw error;
        }
      }
    },
    renameSection: async (section: Gid, name: string) => (await call<AsanaSection>('PUT', `/sections/${section}`, {}, { name })).data,
    createTask: async (data: Record<string, unknown>) =>
      (await call<AsanaTask>('POST', '/tasks', { opt_fields: 'modified_at' }, data)).data,
    createSubtask: async (parent: Gid, data: Record<string, unknown>) =>
      (await call<AsanaTask>('POST', `/tasks/${parent}/subtasks`, { opt_fields: 'modified_at' }, data)).data,
    updateTask: async (gid: Gid, data: Record<string, unknown>) =>
      (await call<AsanaTask>('PUT', `/tasks/${gid}`, { opt_fields: 'modified_at' }, data)).data,
    moveToSection: async (section: Gid, task: Gid) => void (await call('POST', `/sections/${section}/addTask`, {}, { task })),
    comment: async (task: Gid, text: string) => (await call<AsanaStory>('POST', `/tasks/${task}/stories`, {}, { text })).data,
  };
}

export type AsanaApi = ReturnType<typeof createApi>;

/** Runs `fn` over items with at most `limit` requests at a time (Asana's free plan allows ~150 requests a minute). */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/** Reads a whole project: sections, tasks with all levels of subtasks, and (optionally) their comments. */
export async function readProject(
  api: AsanaApi,
  gid: Gid,
  withComments: boolean,
  onProgress: (done: number) => void = () => undefined,
): Promise<RemoteProject> {
  const [me, project, sections, top] = await Promise.all([api.me(), api.project(gid), api.sections(gid), api.tasks(gid)]);
  const tasks = [...top];
  let queue = top.filter((t) => (t.num_subtasks ?? 0) > 0);
  while (queue.length) {
    const levels = await mapLimit(queue, 4, (t) =>
      api.subtasks(t.gid).then((subs) => subs.map((s) => ({ ...s, parent: s.parent ?? { gid: t.gid } }))),
    );
    const subs = levels.flat();
    tasks.push(...subs);
    onProgress(tasks.length);
    queue = subs.filter((t) => (t.num_subtasks ?? 0) > 0);
  }
  const stories: Record<Gid, AsanaStory[]> = {};
  const attachments: Record<Gid, AsanaAttachment[]> = {};
  if (withComments) {
    await mapLimit(tasks, 4, async (t) => {
      stories[t.gid] = (await api.stories(t.gid)).filter((s) => s.resource_subtype === 'comment_added');
      attachments[t.gid] = await api.attachments(t.gid);
    });
  }
  // field definitions: on a free plan Asana may refuse premium features (402) – the backup then says so
  let fieldSettings: RemoteProject['fieldSettings'] = [];
  let fieldSettingsError: string | undefined;
  try {
    fieldSettings = await api.fieldSettings(gid);
  } catch (error) {
    fieldSettingsError = error instanceof Error ? error.message : String(error);
  }
  return { project, sections, tasks, stories, attachments, me, fieldSettings, fieldSettingsError };
}
