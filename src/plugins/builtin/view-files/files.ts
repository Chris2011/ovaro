import type { Attachment } from '@/plugin-api';

/** Files up to this size are kept in the workspace as data URLs (bigger ones would bloat every save and undo step). */
export const MAX_BYTES = 2 * 1024 * 1024;

export type FileKind = 'image' | 'document' | 'link';

export const kindOf = (a: Pick<Attachment, 'mime' | 'url'>): FileKind =>
  a.mime.startsWith('image/') ? 'image' : a.url && /^https?:/i.test(a.url) ? 'link' : 'document';

/** Only stored files (data URLs) and web links: an attachment URL ends up in `src` and `href`. */
export const isSafeUrl = (url: string): boolean => /^(data:|https?:\/\/)/i.test(url);

export function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.readAsDataURL(file);
  });
}

export function formatSize(bytes: number, locale: string): string {
  const [value, unit] = bytes >= 1024 * 1024 ? [bytes / 1024 / 1024, 'MB'] : bytes >= 1024 ? [bytes / 1024, 'KB'] : [bytes, 'B'];
  return `${value.toLocaleString(locale, { maximumFractionDigits: 1 })} ${unit}`;
}
