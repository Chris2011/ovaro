import { isStoredFile, type Attachment } from '@/plugin-api';

/** A file given to the command as a `data:` address (by the AI or the remote API) may have this size; people upload files. */
export const MAX_BYTES = 2 * 1024 * 1024;

export type FileKind = 'image' | 'video' | 'document' | 'link';

export const kindOf = (a: Pick<Attachment, 'mime' | 'url'>): FileKind =>
  a.mime.startsWith('image/') ? 'image' : a.mime.startsWith('video/') ? 'video' : a.url && /^https?:/i.test(a.url) ? 'link' : 'document';

/** Only files and web links: an attachment URL ends up in `src` and `href`. */
export const isSafeUrl = (url: string): boolean => isStoredFile(url) || /^(data:|https?:\/\/)/i.test(url);

export function formatSize(bytes: number, locale: string): string {
  const [value, unit] =
    bytes >= 1024 ** 3
      ? [bytes / 1024 ** 3, 'GB']
      : bytes >= 1024 * 1024
        ? [bytes / 1024 / 1024, 'MB']
        : bytes >= 1024
          ? [bytes / 1024, 'KB']
          : [bytes, 'B'];
  return `${value.toLocaleString(locale, { maximumFractionDigits: 1 })} ${unit}`;
}
