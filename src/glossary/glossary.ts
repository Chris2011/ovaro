import { shallowReactive } from 'vue';
import { toDisposable, type Disposable } from '@/shared/events';

/** A music term with a plain-language explanation. Plugins add terms; `GlossaryTerm` shows them. */
export interface GlossaryEntry {
  id: string;
  /** i18n keys (or plain text). */
  title: string;
  text: string;
}

export const glossary = shallowReactive(new Map<string, GlossaryEntry>());

export function registerTerm(entry: GlossaryEntry): Disposable {
  glossary.set(entry.id, entry);
  return toDisposable(() => {
    if (glossary.get(entry.id) === entry) {
      glossary.delete(entry.id);
    }
  });
}
