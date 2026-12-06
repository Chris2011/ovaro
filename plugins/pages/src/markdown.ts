import type { Page } from '@/plugin-api';

/** Text after an edit and the selection to restore. */
export interface Edit {
  text: string;
  start: number;
  end: number;
}

/** Wraps the selection (or a placeholder) in `before`/`after`, e.g. `**bold**`; the wrapped text stays selected. */
export function wrap(text: string, start: number, end: number, before: string, after: string, placeholder: string): Edit {
  const inner = text.slice(start, end) || placeholder;
  return {
    text: text.slice(0, start) + before + inner + after + text.slice(end),
    start: start + before.length,
    end: start + before.length + inner.length,
  };
}

/** Puts `prefix` in front of every line touched by the selection (headings, lists, checklists, quotes). */
export function prefixLines(text: string, start: number, end: number, prefix: string): Edit {
  const from = text.lastIndexOf('\n', start - 1) + 1;
  const lines = text.slice(from, end).split('\n');
  const changed = lines.map((l) => prefix + l).join('\n');
  return { text: text.slice(0, from) + changed + text.slice(end), start: start + prefix.length, end: end + prefix.length * lines.length };
}

/** The slash command typed at the start of the caret's line (`/head`), if any. */
export function slashAt(text: string, caret: number): { from: number; query: string } | undefined {
  const from = text.lastIndexOf('\n', caret - 1) + 1;
  const m = /^\/([\p{L}\d]*)$/u.exec(text.slice(from, caret));
  return m ? { from, query: m[1]!.toLowerCase() } : undefined;
}

/** Replaces `from…caret` with `snippet`; the caret goes to `|` in the snippet (else its end). */
export function insertAt(text: string, from: number, caret: number, snippet: string): Edit {
  const at = snippet.includes('|') ? snippet.indexOf('|') : snippet.length;
  const clean = snippet.replace('|', '');
  return { text: text.slice(0, from) + clean + text.slice(caret), start: from + at, end: from + at };
}

/** Open checklist items (`- [ ] …`) that are not linked to a task yet, with their line index. */
export function openChecklistItems(content: string): { line: number; prefix: string; text: string }[] {
  return content.split('\n').flatMap((l, line) => {
    const m = /^(\s*[-*] \[ \] )(.+)$/.exec(l);
    return m && !/^\[[^\]]*\]\(task:[\w-]+\)$/.test(m[2]!.trim()) ? [{ line, prefix: m[1]!, text: m[2]!.trim() }] : [];
  });
}

/** A page as a Markdown file: its title as the first heading (unless the content starts with one). */
export const pageMarkdown = (page: Pick<Page, 'title' | 'content'>): string =>
  `${/^#\s/.test(page.content) || !page.title ? '' : `# ${page.title}\n\n`}${page.content}`.trimEnd() + '\n';
