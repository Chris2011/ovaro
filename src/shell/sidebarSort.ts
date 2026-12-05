/** How the sidebar orders favourites and projects: by name (default), newest first, or in the order they were added. */
export const SIDEBAR_SORTS = ['name', 'newest', 'added'] as const;
export type SidebarSort = (typeof SIDEBAR_SORTS)[number];

interface Sortable {
  name: string;
  createdAt?: string;
}

/** A sorted copy; `added` keeps the given order (favourites as starred, projects as created). */
export function sortSidebar<T extends Sortable>(items: readonly T[], sort: SidebarSort): T[] {
  if (sort === 'name') {
    return [...items].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  }
  if (sort === 'newest') {
    return [...items].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  }
  return [...items];
}
