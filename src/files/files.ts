import type { Backend } from '@/backend/backend';
import { provideService } from '@/plugin-host/serviceRegistry';
import { AppError } from '@/shared/errors';
import type { WorkspaceStore } from '@/workspace/workspaceStore';

/**
 * Attached files (ADR-011): they lie in the server's file storage, the workspace holds only their address. The demo
 * keeps them in the page (`blob:`).
 */
export interface FilesService {
  /** The largest file the server takes, in bytes (none: no limit). */
  readonly maxBytes: number | undefined;
  /** Stores a file for the open workspace; returns its address. `onProgress` gets the share sent, from 0 to 1. */
  upload(file: File, onProgress?: (share: number) => void): Promise<string>;
}

declare module '@/plugin-api' {
  interface ServiceMap {
    files: FilesService;
  }
}

/** Whether an address is a file Ovaro stores – not a link to somewhere else. */
export const isStoredFile = (url: string): boolean => /^(\/api\/workspaces\/[\w-]+\/files\/[\w-]+|blob:.+)$/.test(url);

export function startFiles(backend: Backend, store: WorkspaceStore): FilesService {
  const { files } = backend;
  const service: FilesService = {
    maxBytes: files.maxBytes,
    upload: async (file, onProgress) => {
      if (!file.size) {
        throw new AppError('files.empty', 'The file is empty', { name: file.name });
      }
      if (files.maxBytes && file.size > files.maxBytes) {
        throw new AppError('files.tooLarge', 'The file is too large', { name: file.name, max: Math.round(files.maxBytes / 1024 / 1024) });
      }
      return files.upload(store.ws.id, file, onProgress);
    },
  };
  provideService('files', service);
  return service;
}
