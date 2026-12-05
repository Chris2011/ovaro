/**
 * A small, safe Markdown renderer for descriptions, comments, pages and AI answers: headings, bold, italic, strike,
 * inline code, code blocks, links, lists (also `- [ ]` checklists), quotes, rules and mentions
 * `@[Name](user:<id>)` / links to tasks `[Name](task:<id>)`.
 *
 * Safety: the whole input is HTML-escaped first; only the tags added here exist in the output, and link targets are
 * limited to http(s), mailto and the app's own `task:`/`project:`/`page:` refs.
 */

const escapeHtml = (s: string): string =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');

const REF = /^(task|project|page|goal|portfolio):([\w-]+)$/;

function href(target: string): string | undefined {
  const t = target.trim();
  const ref = REF.exec(t);
  if (ref) {
    const [, kind, id] = ref;
    return kind === 'task' ? `?task=${id}` : `/${kind === 'project' ? 'projects' : `${kind}s`}/${id}`;
  }
  return /^(https?:|mailto:)/i.test(t) ? t : undefined;
}

/** Inline formatting of one escaped line. */
function inline(text: string): string {
  const codes: string[] = [];
  let s = text.replace(/`([^`]+)`/g, (_m, code: string) => {
    codes.push(`<code>${code}</code>`);
    return `⟦${codes.length - 1}⟧`;
  });
  s = s.replace(/@\[([^\]]+)\]\(user:[\w-]+\)/g, '<span class="ov-mention">@$1</span>');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label: string, target: string) => {
    const url = href(target.replaceAll('&amp;', '&'));
    if (!url) {
      return m;
    }
    const external = /^https?:/i.test(url);
    return `<a href="${escapeHtml(url)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${label}</a>`;
  });
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<]+)/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  s = s.replace(/(^|\W)_([^_\s][^_]*)_(?=\W|$)/g, '$1<em>$2</em>');
  s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
  // ⟦n⟧ marks code spans that inline formatting must not touch
  return s.replace(/⟦(\d+)⟧/g, (_m, i: string) => codes[Number(i)]!);
}

export function renderMarkdown(source: string): string {
  const lines = escapeHtml(source ?? '').split(/\r?\n/);
  const out: string[] = [];
  let list: 'ul' | 'ol' | undefined;
  let para: string[] = [];
  let code: string[] | undefined;

  const flushPara = () => {
    if (para.length) {
      out.push(`<p>${para.map(inline).join('<br>')}</p>`);
      para = [];
    }
  };
  const closeList = () => {
    if (list) {
      out.push(`</${list}>`);
      list = undefined;
    }
  };

  for (const line of lines) {
    if (code) {
      if (line.startsWith('```')) {
        out.push(`<pre><code>${code.join('\n')}</code></pre>`);
        code = undefined;
      } else {
        code.push(line);
      }
      continue;
    }
    if (line.startsWith('```')) {
      flushPara();
      closeList();
      code = [];
      continue;
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    const bullet = /^\s*[-*+]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (heading) {
      flushPara();
      closeList();
      out.push(`<h${heading[1]!.length}>${inline(heading[2]!)}</h${heading[1]!.length}>`);
    } else if (bullet || numbered) {
      flushPara();
      const kind = bullet ? 'ul' : 'ol';
      if (list !== kind) {
        closeList();
        out.push(`<${kind}>`);
        list = kind;
      }
      const item = (bullet ?? numbered)![1]!;
      const check = /^\[( |x)\]\s+(.*)$/i.exec(item);
      out.push(check ? `<li>${check[1] === ' ' ? '☐' : '☑'} ${inline(check[2]!)}</li>` : `<li>${inline(item)}</li>`);
    } else if (/^&gt;\s?/.test(line)) {
      flushPara();
      closeList();
      out.push(`<blockquote>${inline(line.replace(/^&gt;\s?/, ''))}</blockquote>`);
    } else if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) {
      flushPara();
      closeList();
      out.push('<hr>');
    } else if (!line.trim()) {
      flushPara();
      closeList();
    } else {
      closeList();
      para.push(line);
    }
  }
  if (code) {
    out.push(`<pre><code>${code.join('\n')}</code></pre>`);
  }
  flushPara();
  closeList();
  return out.join('');
}

/** Markdown reduced to plain text (search, previews, notifications). */
export const markdownToText = (source: string): string =>
  (source ?? '')
    .replace(/@\[([^\]]+)\]\(user:[\w-]+\)/g, '@$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_~`#>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
