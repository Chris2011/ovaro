import { shallowReactive } from 'vue';
import { toDisposable, type Disposable } from '@/shared/events';

/** A frequently asked question with its answer. Plugins add theirs; the FAQ page (and later the guide) shows them. */
export interface FaqEntry {
  /** Unique; also the anchor on the FAQ page (`/faq#<id>`). */
  id: string;
  /** i18n keys (or plain text). */
  question: string;
  answer: string;
  /** The plugin the entry belongs to, and its name (an i18n key) – set by the plugin host. */
  pluginId: string;
  pluginName: string;
}

export const faq = shallowReactive(new Map<string, FaqEntry>());

export function registerFaq(entry: FaqEntry): Disposable {
  faq.set(entry.id, entry);
  return toDisposable(() => {
    if (faq.get(entry.id) === entry) {
      faq.delete(entry.id);
    }
  });
}
