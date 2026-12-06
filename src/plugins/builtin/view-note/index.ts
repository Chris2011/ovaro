import { API_VERSION, AppError, newId, type Id, type Plugin } from '@/plugin-api';
import de from './i18n/de.json';
import en from './i18n/en.json';
import { noteOf } from './note';
import NoteView from './NoteView.vue';

/** Note (MASTERPLAN 7.8): one Markdown document per project, kept as a page of that project. */
export const viewNotePlugin: Plugin = {
  manifest: {
    id: 'view-note',
    name: 'view-note.name',
    description: 'view-note.description',
    version: '1.0.1',
    icon: 'note',
    apiVersion: API_VERSION,
    builtin: true,
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    const workspace = ctx.services.get('workspace');

    ctx.commands.register({
      id: 'note.save',
      title: 'view-note.commands.save',
      palette: false,
      undoable: true,
      description: "Replaces the Markdown text of a project's note (created on first save).",
      params: {
        type: 'object',
        properties: { projectId: { type: 'string' }, content: { type: 'string', description: 'Markdown' } },
        required: ['projectId', 'content'],
      },
      run: (p: { projectId: Id; content: string }) =>
        workspace.mutate((w) => {
          const project = w.projects[p.projectId];
          if (!project) {
            throw new AppError('projects.notFound', `Project "${p.projectId}" not found`, { id: p.projectId });
          }
          const now = new Date().toISOString();
          const note = noteOf(w, project.id);
          if (note) {
            if (note.content !== p.content) {
              note.content = p.content;
              note.updatedAt = now;
            }
            return note.id;
          }
          const id = newId();
          w.pages[id] = {
            id,
            title: project.name,
            icon: 'note',
            content: p.content,
            projectId: project.id,
            authorId: w.meId,
            createdAt: now,
            updatedAt: now,
          };
          return id;
        }),
    });

    ctx.ui.registerProjectView({ kind: 'note', label: 'views.note', icon: 'note', component: NoteView, props: { ctx }, order: 90 });
  },
};
