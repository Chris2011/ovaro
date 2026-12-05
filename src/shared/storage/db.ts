import { Dexie, type Table } from 'dexie';

/**
 * The one IndexedDB database of Ovaro. It only declares the tables; each feature owns the code that
 * reads and writes its table (settings/settingsRepo, workspace/workspaceRepo, plugin-host/pluginStorage).
 */
export interface SettingRow {
  key: string;
  value: unknown;
}

export interface WorkspaceRow {
  id: string;
  name: string;
  updatedAt: string;
  /** Workspace JSON; validated by the workspace feature when it is loaded. */
  data: unknown;
}

/** Bytes of an attachment, kept out of the workspace JSON. */
export interface FileRow {
  key: string;
  blob: Blob;
}

export interface PluginDataRow {
  pluginId: string;
  key: string;
  value: unknown;
}

export class OvaroDb extends Dexie {
  declare settings: Table<SettingRow, string>;
  declare workspaces: Table<WorkspaceRow, string>;
  declare files: Table<FileRow, string>;
  declare pluginData: Table<PluginDataRow, [string, string]>;

  constructor(name = 'ovaro') {
    super(name);
    this.version(1).stores({
      settings: 'key',
      workspaces: 'id, updatedAt, name',
      files: 'key',
      pluginData: '[pluginId+key], pluginId',
    });
  }
}
