import { AppError } from '@/shared/errors';
import { toDisposable, type Disposable } from '@/shared/events';
import type { PluginManifest } from './host';

/**
 * Open map of the services plugins can use, keyed by id. The plugin API does not list them: whoever offers
 * a service – a core feature or a plugin – adds its own entry by declaration merging, next to its code:
 *
 *   declare module '@/plugin-api' {
 *     interface ServiceMap { theory: Theory }
 *   }
 *
 * New services therefore never change the plugin API.
 */
// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
export interface ServiceMap {}

export type ServiceId = keyof ServiceMap & string;

/** Hands a plugin's registration to the host, which disposes it when the plugin is switched off. */
export type Track = <D extends Disposable>(disposable: D) => D;

export interface ProvideOptions<K extends ServiceId> {
  /**
   * The view one plugin gets, e.g. without microphone access when its manifest does not ask for it, or with
   * registrations that `track` withdraws when the plugin is switched off. Without it every plugin gets the
   * service itself.
   */
  forPlugin?(plugin: PluginManifest, track: Track): ServiceMap[K];
}

interface Entry {
  service: unknown;
  forPlugin?(plugin: PluginManifest, track: Track): unknown;
}

const services = new Map<string, Entry>();

/** Offers a service under `id`; disposing withdraws it. One provider per id. */
export function provideService<K extends ServiceId>(id: K, service: ServiceMap[K], options: ProvideOptions<K> = {}): Disposable {
  if (services.has(id)) {
    throw new AppError('service.duplicate', `Service "${id}" is already provided`, { id });
  }
  services.set(id, { service, forPlugin: options.forPlugin });
  return toDisposable(() => services.delete(id));
}

/**
 * The service under `id` – for `plugin`, the view its provider gives that plugin. Throws `service.missing`
 * when nobody provides it (declare a `dependsOn`).
 */
export function getService<K extends ServiceId>(id: K, plugin?: PluginManifest, track: Track = (d) => d): ServiceMap[K] {
  const entry = services.get(id);
  if (!entry) {
    throw new AppError('service.missing', `Service "${id}" is not available`, { id });
  }
  return (plugin && entry.forPlugin ? entry.forPlugin(plugin, track) : entry.service) as ServiceMap[K];
}
