/**
 * Scores how well `query` matches `text`: lower is better, `undefined` means no match.
 * A plain substring wins (score = its position); otherwise the query letters must appear in
 * order, and the score grows with the gaps between them.
 */
export function fuzzyScore(text: string, query: string): number | undefined {
  const q = query.trim().toLowerCase();
  if (!q) {
    return 0;
  }
  const hay = text.toLowerCase();
  const direct = hay.indexOf(q);
  if (direct >= 0) {
    return direct;
  }
  let pos = -1;
  let gaps = 0;
  for (const ch of q) {
    const next = hay.indexOf(ch, pos + 1);
    if (next < 0) {
      return undefined;
    }
    gaps += next - pos - 1;
    pos = next;
  }
  return 100 + gaps;
}
