import { toBase64 } from '@/shared/base64';
import type { Attachment, Id } from '@/workspace/types';
import { isStoredFile } from './files';

/**
 * Files inside an Ovaro file (.ovaro): a backup is complete in one file, so the stored files are written into its
 * attachments as `data:` addresses – and stored again when it is brought in.
 */

/** A browser can only make one file of so much text: what goes beyond stays a reference. */
const MAX_TOTAL = 200 * 1024 * 1024;

/** Writes the stored files into the attachments (a copy, please). Returns how many were left out: too large or not there. */
export async function embedFiles(attachments: Record<Id, Attachment>): Promise<number> {
  let left = 0;
  let total = 0;
  for (const a of Object.values(attachments)) {
    if (!a.url || !isStoredFile(a.url)) {
      continue;
    }
    const answer = total + a.size <= MAX_TOTAL ? await fetch(a.url).catch(() => undefined) : undefined;
    if (!answer?.ok) {
      left++;
      continue;
    }
    const data = await answer.arrayBuffer();
    total += data.byteLength;
    a.url = `data:${a.mime || 'application/octet-stream'};base64,${toBase64(data)}`;
  }
  return left;
}

/** The files written into the attachments, taken out (their attachments have no address then). */
export function takeFiles(attachments: Record<Id, Attachment>): { id: Id; url: string }[] {
  const taken: { id: Id; url: string }[] = [];
  for (const a of Object.values(attachments)) {
    if (a.url?.startsWith('data:')) {
      taken.push({ id: a.id, url: a.url });
      delete a.url;
    }
  }
  return taken;
}

/** A taken file, ready to upload. (Not with `fetch`: the app's Content-Security-Policy allows no `data:` there.) */
export function fileOf(url: string, name: string): File {
  const [head = '', type = ''] = /^data:([^;,]*)[^,]*,/.exec(url) ?? [];
  const rest = url.slice(head.length);
  const bytes = head.includes(';base64') ? Uint8Array.from(atob(rest), (c) => c.charCodeAt(0)) : decodeURIComponent(rest);
  return new File([bytes], name, { type });
}
