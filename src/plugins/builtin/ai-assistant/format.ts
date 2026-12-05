/** Formats a number in the app's language (vue-i18n's `n`). */
type NumberFormat = (value: number, options: Intl.NumberFormatOptions) => string;

/** 1.93 GB, 512.4 MB, 12 kB */
export function formatBytes(n: NumberFormat, bytes: number): string {
  if (bytes >= 1e9) {
    return `${n(bytes / 1e9, { maximumFractionDigits: 2 })} GB`;
  }
  return bytes >= 1e6 ? `${n(bytes / 1e6, { maximumFractionDigits: 1 })} MB` : `${Math.round(bytes / 1e3)} kB`;
}

/** 1.2K, 3.4M – short counts. */
export const formatCount = (n: NumberFormat, count: number) => n(count, { notation: 'compact', maximumFractionDigits: 1 });
