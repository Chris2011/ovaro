/** Whether every word of the search appears somewhere in the texts (name, description, id); an empty search finds all. */
export function matchesSearch(search: string, ...texts: (string | undefined)[]): boolean {
  const hay = texts.join(' ').toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => hay.includes(word));
}
