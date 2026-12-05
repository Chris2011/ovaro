import type { Id, Page, Workspace } from '@/plugin-api';

/** shortcut: the note is the project's page with icon `note` (no own marker in the model); add a field if pages need more kinds. */
export const noteOf = (ws: Workspace, projectId: Id): Page | undefined =>
  Object.values(ws.pages).find((p) => p.projectId === projectId && p.icon === 'note');
