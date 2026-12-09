import { shallowReactive } from 'vue';
import { contribute } from '@/shared/contributions';
import type { Disposable } from '@/shared/events';

/** One thing to link, e.g. an issue. */
export interface LinkOption {
  id: string;
  label: string;
  /** Short reference in front of the label, e.g. `#12`. */
  number: string;
  /** Heading it is listed under, e.g. its project. Options of a group follow each other. */
  group: string;
  done?: boolean;
  /** The Markdown that goes into the text. */
  insert: string;
}

/** What `#<prefix>` offers in descriptions and comments, e.g. `#gh` the GitHub issues. */
export interface LinkSource {
  id: string;
  /** Lower-case letters after the `#`. */
  prefix: string;
  /** Best first; reactive (read inside `computed`). */
  find: (query: string) => LinkOption[];
  /** i18n key: what to do when there is nothing to link yet. */
  empty: string;
  pluginId?: string;
}

export const linkSources = shallowReactive<LinkSource[]>([]);

export const registerLinkSource = (source: LinkSource): Disposable => contribute(linkSources, source);

/** Text before the caret that ends in `#<prefix>` and maybe words to filter by: the source, and where the `#` is. */
export function linkSourceAt(before: string): { source: LinkSource; start: number; query: string } | undefined {
  const m = /(?:^|\s)#([a-z]+)(?:[ :]([^\n#@]{0,40}))?$/i.exec(before);
  const source = m && linkSources.find((s) => s.prefix === m[1]!.toLowerCase());
  return source ? { source, start: before.indexOf('#', m.index), query: m[2] ?? '' } : undefined;
}
