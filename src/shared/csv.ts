/** CSV reading and writing (RFC 4180), shared by importers and exporters. */

/** The delimiter of the first line (outside quotes): `,`, `;` or tab, whichever occurs most; `,` when none. */
export function detectDelimiter(text: string): string {
  const counts: Record<string, number> = { ',': 0, ';': 0, '\t': 0 };
  let quoted = false;
  for (const c of text) {
    if (c === '"') {
      quoted = !quoted;
    } else if (!quoted && (c === '\n' || c === '\r')) {
      break;
    } else if (!quoted && c in counts) {
      counts[c]!++;
    }
  }
  const [best, n] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]!;
  return n > 0 ? best : ',';
}

/**
 * Parses CSV (RFC 4180): quoted fields may hold delimiters, line breaks and doubled quotes (`""`). A BOM is dropped,
 * CRLF and LF both end a row, empty rows are skipped.
 */
export function parseCsv(text: string, delimiter = detectDelimiter(text.replace(/^﻿/, ''))): string[][] {
  const s = text.replace(/^﻿/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let wasQuoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (quoted) {
      if (c !== '"') {
        field += c;
      } else if (s[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = false;
      }
    } else if (c === '"' && field === '' && !wasQuoted) {
      quoted = true;
      wasQuoted = true;
    } else if (c === delimiter) {
      row.push(field);
      field = '';
      wasQuoted = false;
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') {
        i++;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      wasQuoted = false;
    } else {
      field += c;
    }
  }
  if (field !== '' || wasQuoted || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ''));
}

/** Writes rows as CSV (CRLF line ends); fields with the delimiter, quotes, line breaks or outer spaces are quoted. */
export function toCsv(rows: readonly (readonly string[])[], delimiter = ','): string {
  const quote = (f: string) => (f.includes(delimiter) || /["\r\n]|^\s|\s$/.test(f) ? `"${f.replaceAll('"', '""')}"` : f);
  return rows.map((r) => r.map(quote).join(delimiter)).join('\r\n');
}
