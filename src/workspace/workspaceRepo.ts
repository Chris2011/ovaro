import { AppError, fail, type Result } from '@/shared/errors';
import type { OvaroDb } from '@/shared/storage/db';
import { migrateWorkspace } from './schema';
import type { Workspace } from './types';

export interface WorkspaceListItem {
  id: string;
  name: string;
  updatedAt: string;
}

export type WorkspaceRepo = ReturnType<typeof createWorkspaceRepo>;

/** Saved workspaces in the `workspaces` table; loading validates and migrates the stored JSON. */
export function createWorkspaceRepo(db: OvaroDb) {
  return {
    async save(ws: Workspace): Promise<void> {
      // JSON round trip: strips Vue proxies so IndexedDB can clone the value.
      const data = JSON.parse(JSON.stringify(ws)) as Workspace;
      data.meta.updatedAt = new Date().toISOString();
      await db.workspaces.put({ id: data.id, name: data.name, updatedAt: data.meta.updatedAt, data });
    },
    async load(id: string): Promise<Result<Workspace>> {
      const row = await db.workspaces.get(id);
      if (!row) {
        return fail(new AppError('workspace.notFound', 'Workspace not found', { id }));
      }
      return migrateWorkspace(row.data);
    },
    /** Newest first, without the data. */
    async list(): Promise<WorkspaceListItem[]> {
      const rows = await db.workspaces.orderBy('updatedAt').reverse().toArray();
      return rows.map(({ id, name, updatedAt }) => ({ id, name, updatedAt }));
    },
    async remove(id: string): Promise<void> {
      await db.workspaces.delete(id);
    },
  };
}
