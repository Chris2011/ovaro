import { shallowRef } from 'vue';

/** The parsed file waiting on the import page (set by `format-csv.import`). */
export const pending = shallowRef<{ name: string; rows: string[][]; projectId?: string }>();
