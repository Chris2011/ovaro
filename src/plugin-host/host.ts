import { AppError, toAppError } from '@/shared/errors';
import { Emitter, type Disposable } from '@/shared/events';
import type { PackageId } from './packages';

export type PluginPermission = 'audio-input' | 'midi' | 'network' | 'storage' | 'clipboard';

export interface PluginManifest {
  /** Lowercase id, e.g. `tuner` or `acme.my-plugin`. */
  id: string;
  /** i18n key or plain text. */
  name: string;
  version: string;
  /** Plugin API version the plugin was built against. */
  apiVersion: number;
  description?: string;
  permissions?: PluginPermission[];
  dependsOn?: string[];
  builtin?: boolean;
  /** Its icon: a name of the UI library's icons (`OvIcon`, e.g. `target`); none = the general plugin icon. */
  icon?: string;
  /** Instrument package the plugin belongs to (e.g. `riffwerk`); none = for everyone. */
  package?: PackageId;
}

export interface Plugin<C> {
  manifest: PluginManifest;
  activate(ctx: C): void | Promise<void>;
  deactivate?(): void | Promise<void>;
}

export type PluginState = 'inactive' | 'active' | 'disabled' | 'error';

export interface PluginInfo {
  manifest: PluginManifest;
  state: PluginState;
  error?: AppError;
}

interface PluginRecord<C> {
  plugin: Plugin<C>;
  state: PluginState;
  error?: AppError;
  disposables: Disposable[];
}

export interface PluginHostOptions<C> {
  apiVersion: number;
  /** Builds the context for one plugin; every registration must go through `track`. */
  createContext(manifest: PluginManifest, track: <D extends Disposable>(d: D) => D): C;
  isDisabled?(id: string): boolean;
  onError?(id: string, error: AppError): void;
}

const ID_PATTERN = /^[a-z0-9][a-z0-9-]*(\.[a-z0-9-]+)*$/;
const VERSION_PATTERN = /^\d+\.\d+\.\d+(-[\w.]+)?$/;

/**
 * Loads, activates and isolates plugins. A failing plugin ends up in state `error`, everything it
 * registered is disposed again and the rest of the app keeps running.
 */
export class PluginHost<C> {
  readonly changed = new Emitter<void>();
  private records = new Map<string, PluginRecord<C>>();

  constructor(private readonly options: PluginHostOptions<C>) {}

  register(plugin: Plugin<C>): void {
    const m = plugin.manifest;
    if (!ID_PATTERN.test(m.id)) {
      throw new AppError('plugin.invalidId', `Invalid plugin id "${m.id}"`, { id: m.id });
    }
    if (!VERSION_PATTERN.test(m.version)) {
      throw new AppError('plugin.invalidVersion', `Invalid version "${m.version}"`, { id: m.id });
    }
    if (this.records.has(m.id)) {
      throw new AppError('plugin.duplicate', `Plugin "${m.id}" is already registered`, { id: m.id });
    }
    const disabled = this.options.isDisabled?.(m.id) ?? false;
    this.records.set(m.id, { plugin, state: disabled ? 'disabled' : 'inactive', disposables: [] });
    this.changed.emit();
  }

  /** Removes a plugin entirely (an uninstalled external plugin): switches it off first. */
  async unregister(id: string): Promise<void> {
    if (!this.records.has(id)) {
      return;
    }
    await this.deactivate(id);
    this.records.delete(id);
    this.changed.emit();
  }

  list(): PluginInfo[] {
    return [...this.records.values()].map((r) => ({ manifest: r.plugin.manifest, state: r.state, error: r.error }));
  }

  get(id: string): PluginInfo | undefined {
    return this.list().find((p) => p.manifest.id === id);
  }

  async activateAll(): Promise<void> {
    for (const [id, record] of this.records) {
      if (record.state === 'inactive') {
        await this.activate(id);
      }
    }
  }

  /** Returns true when the plugin is active afterwards. */
  async activate(id: string, chain: string[] = []): Promise<boolean> {
    const record = this.records.get(id);
    if (!record) {
      return false;
    }
    if (record.state === 'active') {
      return true;
    }
    if (record.state === 'disabled' || record.state === 'error') {
      return false;
    }
    const m = record.plugin.manifest;
    if (chain.includes(id)) {
      return this.failed(
        record,
        new AppError('plugin.cycle', 'Plugin dependencies form a cycle', { id, chain: [...chain, id].join(' → ') }),
      );
    }
    if (m.apiVersion > this.options.apiVersion) {
      return this.failed(
        record,
        new AppError('plugin.apiVersion', 'Plugin needs a newer app', { id, needed: m.apiVersion, available: this.options.apiVersion }),
      );
    }
    for (const dep of m.dependsOn ?? []) {
      if (!(await this.activate(dep, [...chain, id]))) {
        return this.failed(record, new AppError('plugin.dependency', 'A required plugin is missing or inactive', { id, dependency: dep }));
      }
    }
    const track = <D extends Disposable>(d: D): D => {
      record.disposables.push(d);
      return d;
    };
    try {
      await record.plugin.activate(this.options.createContext(m, track));
      record.state = 'active';
      record.error = undefined;
      this.changed.emit();
      return true;
    } catch (error) {
      return this.failed(record, toAppError(error, 'plugin.activateFailed'));
    }
  }

  async deactivate(id: string): Promise<void> {
    const record = this.records.get(id);
    if (!record || record.state !== 'active') {
      return;
    }
    // Dependents first.
    for (const [otherId, other] of this.records) {
      if (other.state === 'active' && other.plugin.manifest.dependsOn?.includes(id)) {
        await this.deactivate(otherId);
      }
    }
    try {
      await record.plugin.deactivate?.();
    } catch (error) {
      console.error(`[ovaro] plugin ${id} failed to deactivate`, error);
    }
    this.disposeAll(record);
    record.state = 'inactive';
    this.changed.emit();
  }

  async setEnabled(id: string, enabled: boolean): Promise<void> {
    const record = this.records.get(id);
    if (!record) {
      return;
    }
    if (enabled) {
      if (record.state === 'disabled' || record.state === 'error') {
        record.state = 'inactive';
        record.error = undefined;
      }
      await this.activate(id);
    } else {
      await this.deactivate(id);
      record.state = 'disabled';
      this.changed.emit();
    }
  }

  /** Switches every plugin of a package on or off. */
  async setPackageEnabled(pkg: PackageId, enabled: boolean): Promise<void> {
    for (const [id, record] of this.records) {
      if (record.plugin.manifest.package === pkg) {
        await this.setEnabled(id, enabled);
      }
    }
  }

  private failed(record: PluginRecord<C>, error: AppError): false {
    this.disposeAll(record);
    record.state = 'error';
    record.error = error;
    this.changed.emit();
    this.options.onError?.(record.plugin.manifest.id, error);
    return false;
  }

  private disposeAll(record: PluginRecord<C>): void {
    for (const d of record.disposables.reverse()) {
      try {
        d.dispose();
      } catch (error) {
        console.error('[ovaro] dispose failed', error);
      }
    }
    record.disposables = [];
  }
}
