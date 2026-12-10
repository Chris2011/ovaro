import { API_VERSION, AppError, isStoredFile, newId, type Id, type Plugin } from '@/plugin-api';
import AttachmentsSection from './AttachmentsSection.vue';
import { isSafeUrl, MAX_BYTES } from './files';
import FilesView from './FilesView.vue';
import de from './i18n/de.json';
import en from './i18n/en.json';

/**
 * Files (MASTERPLAN 7.8): attachments in the task pane (images, documents, videos … in the file storage, or links) and
 * the Files tab of a project with every attachment of its tasks.
 */
export const viewFilesPlugin: Plugin = {
  manifest: {
    id: 'view-files',
    name: 'view-files.name',
    description: 'view-files.description',
    version: '1.1.0',
    icon: 'attach',
    apiVersion: API_VERSION,
    builtin: true,
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    const workspace = ctx.services.get('workspace');

    ctx.commands.register({
      id: 'attachment.add',
      title: 'view-files.commands.add',
      palette: false,
      undoable: true,
      description: `Attaches a file (its address after an upload, or a data: URL of at most ${MAX_BYTES / 1024 / 1024} MB) or a web link (https://…) to a task; returns its id.`,
      params: {
        type: 'object',
        properties: {
          taskId: { type: 'string' },
          name: { type: 'string' },
          url: { type: 'string', description: 'Address of an uploaded file, data: URL of a small one, or an http(s) link' },
          mime: { type: 'string', description: 'MIME type, e.g. image/png' },
          size: { type: 'integer', minimum: 0, description: 'Size in bytes' },
        },
        required: ['taskId', 'url'],
      },
      run: (p: { taskId: Id; name?: string; url: string; mime?: string; size?: number }) => {
        const url = p.url?.trim() ?? '';
        if (!isSafeUrl(url)) {
          throw new AppError('attachment.invalidUrl', 'Only files and http(s) links can be attached');
        }
        const isInline = url.startsWith('data:');
        const isFile = isInline || isStoredFile(url);
        // base64 makes 3 bytes 4 characters; the small allowance is the "data:…;base64," prefix
        if (isInline && url.length > (MAX_BYTES * 4) / 3 + 256) {
          throw new AppError('attachment.tooLarge', 'The file is too large', { max: MAX_BYTES });
        }
        return workspace.mutate((w) => {
          if (!w.tasks[p.taskId]) {
            throw new AppError('tasks.notFound', `Task "${p.taskId}" not found`, { id: p.taskId });
          }
          const id = newId();
          const mime = p.mime || (isFile ? (/^data:([^;,]+)/.exec(url)?.[1] ?? 'application/octet-stream') : 'text/uri-list');
          w.attachments[id] = {
            id,
            target: { type: 'task', id: p.taskId },
            name: p.name?.trim() || url.slice(0, 80),
            mime,
            size: p.size ?? 0,
            url,
            uploadedById: w.meId,
            createdAt: new Date().toISOString(),
          };
          return id;
        });
      },
    });

    ctx.commands.register({
      id: 'attachment.remove',
      title: 'view-files.commands.remove',
      palette: false,
      undoable: true,
      description: 'Removes an attachment.',
      params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      run: (p: { id: Id }) =>
        workspace.mutate((w) => {
          if (!w.attachments[p.id]) {
            throw new AppError('attachments.notFound', `Attachment "${p.id}" not found`, { id: p.id });
          }
          delete w.attachments[p.id];
        }),
    });

    ctx.commands.register({
      id: 'attachment.annotate',
      title: 'view-files.commands.annotate',
      palette: false,
      undoable: true,
      description:
        'Proofing: pins a note to a spot of an image attachment (x, y from 0 to 1). The note becomes a subtask of the task; returns the subtask id.',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Attachment id' },
          x: { type: 'number', minimum: 0, maximum: 1 },
          y: { type: 'number', minimum: 0, maximum: 1 },
          text: { type: 'string' },
        },
        required: ['id', 'x', 'y', 'text'],
      },
      run: async (p: { id: Id; x: number; y: number; text: string }) => {
        const a = workspace.get().attachments[p.id];
        if (!a || a.target.type !== 'task') {
          throw new AppError('attachments.notFound', `Attachment "${p.id}" not found`, { id: p.id });
        }
        if (!p.text?.trim() || !(p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)) {
          throw new AppError('command.failed', 'A note needs text and a spot inside the image');
        }
        // same undo step: the subtask and the pin
        const sub = await ctx.commands.execute<Id>('task.create', { name: p.text.trim(), parentId: a.target.id });
        if (!sub.ok) {
          throw sub.error;
        }
        workspace.mutate((w) => {
          (w.attachments[p.id]!.annotations ??= []).push({
            id: newId(),
            x: p.x,
            y: p.y,
            taskId: sub.value,
            authorId: w.meId,
            createdAt: new Date().toISOString(),
          });
        });
        return sub.value;
      },
    });
    ctx.commands.register({
      id: 'attachment.removeAnnotation',
      title: 'view-files.commands.removeAnnotation',
      palette: false,
      undoable: true,
      description: 'Removes a proofing note from an image (its subtask stays).',
      params: {
        type: 'object',
        properties: { id: { type: 'string' }, annotationId: { type: 'string' } },
        required: ['id', 'annotationId'],
      },
      run: (p: { id: Id; annotationId: Id }) =>
        workspace.mutate((w) => {
          const a = w.attachments[p.id];
          if (a?.annotations) {
            a.annotations = a.annotations.filter((n) => n.id !== p.annotationId);
          }
        }),
    });

    ctx.ui.registerTaskSection({ id: 'attachments', component: AttachmentsSection, props: { ctx }, order: 50 });
    ctx.ui.registerProjectView({
      kind: 'files',
      label: 'views.files',
      icon: 'files',
      component: FilesView,
      props: { ctx },
      order: 80,
      myTasks: true,
    });
  },
};
