/** List markers a pasted line may start with: "- ", "* ", "• ", "1. ", "2) ", "[ ] ", "[x] ". */
const MARKER = /^(?:[-*•–]|\d+[.)]|\[[ xX]\])\s+/;

/** Pasted text as one entry per non-empty line, trimmed and without list markers. */
export function splitPastedLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim().replace(MARKER, '').trim())
    .filter(Boolean);
}
