/** Something the help can answer with: a FAQ entry, a guide, a glossary term, a tour or a command – already translated. */
export interface HelpDoc {
  kind: 'faq' | 'guide' | 'glossary' | 'tour' | 'command';
  id: string;
  title: string;
  text: string;
}

/** Words that say nothing about the topic of a question (English and German). */
const STOP_WORDS = new Set(
  [
    'how can could does what where which when why who the and for with from into this that there have want would should my me mine you your its are was were will about please not work works working get',
    'wie kann könnte was wo welche welcher welches wann warum wer der die das den dem des und für mit von aus diese dieser dieses ich mich mein meine meinen mir du dein deine ist sind war wird will bitte auch noch ein eine einen einem einer gibt geht mache machen nicht funktioniert funktionieren',
  ]
    .join(' ')
    .split(' '),
);
const words = (text: string) =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
/** Endings of English and German words, longest first. */
const ENDINGS = ['ungen', 'ung', 'ing', 'ern', 'en', 'er', 'es', 'ed', 'e', 's'];
/** "tuning", "tuner", "tune" → "tun"; "Stimmung", "stimme" → "stimm": a stem, so other forms of a word match too. */
function stem(word: string): string {
  const ending = ENDINGS.find((e) => word.endsWith(e) && word.length - e.length >= 3);
  return ending ? word.slice(0, -ending.length) : word;
}
/** Earlier kinds win a tie: an answer or a guide beats a word explanation, which beats a tour or a command. */
const KIND_ORDER = { faq: 0, guide: 1, glossary: 2, tour: 3, command: 4 } as const;

/**
 * The help without AI: a question in plain words is matched against FAQ, guides, glossary, tours and commands. Each topic word
 * (stop words left out) that starts a word of an entry counts – three times in its title, once in its text; the whole
 * question found as it is counts extra. Best first, at most `limit`.
 */
export function searchHelp(question: string, docs: readonly HelpDoc[], limit = 6): HelpDoc[] {
  const stems = [...new Set(words(question).filter((w) => w.length > 2 && !STOP_WORDS.has(w)))].map(stem);
  if (!stems.length) {
    return [];
  }
  const phrase = question.trim().toLowerCase();
  return docs
    .map((doc) => {
      const title = words(doc.title);
      const text = words(doc.text);
      const hits = (list: string[], s: string) => list.some((w) => w.startsWith(s));
      const score =
        stems.reduce((sum, s) => sum + (hits(title, s) ? 3 : 0) + (hits(text, s) ? 1 : 0), 0) +
        (`${doc.title} ${doc.text}`.toLowerCase().includes(phrase) ? 3 : 0);
      return { doc, score };
    })
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score || KIND_ORDER[a.doc.kind] - KIND_ORDER[b.doc.kind])
    .slice(0, limit)
    .map((hit) => hit.doc);
}
