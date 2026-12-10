/**
 * Where attached files lie (ADR-011): an S3 bucket – any service that speaks S3: AWS, Cloudflare R2, Hetzner, MinIO … –
 * when OVARO_S3_BUCKET is set, otherwise a folder on the server (OVARO_FILES_DIR). The database keeps only a reference;
 * files stream through, they are never held in memory as a whole.
 */
import { createHash, createHmac } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import http, { type IncomingMessage } from 'node:http';
import https from 'node:https';
import { join, resolve } from 'node:path';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export interface Storage {
  /** For the log at the start. */
  name: string;
  /** Stores a file of exactly `size` bytes; nothing stays behind when it fails. */
  put(id: string, body: Readable, size: number): Promise<void>;
  /** The file, or its bytes `start` to `end` (both included). */
  get(id: string, range?: { start: number; end: number }): Promise<Readable>;
  remove(id: string): Promise<void>;
}

export function folderStorage(dir: string): Storage {
  const path = (id: string) => join(dir, id);
  return {
    name: `folder ${dir}`,
    async put(id, body, size) {
      await mkdir(dir, { recursive: true });
      const part = `${path(id)}.part`;
      try {
        await pipeline(body, createWriteStream(part));
        if ((await stat(part)).size !== size) {
          throw new Error('the file arrived incomplete');
        }
        await rename(part, path(id));
      } catch (error) {
        await rm(part, { force: true });
        throw error;
      }
    },
    async get(id, range) {
      await stat(path(id));
      return createReadStream(path(id), range);
    },
    remove: (id) => rm(path(id), { force: true }),
  };
}

export interface S3 {
  endpoint: string;
  region: string;
  bucket: string;
  accessKey: string;
  secretKey: string;
}

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');
const hmac = (key: string | Buffer, text: string) => createHmac('sha256', key).update(text).digest();

/**
 * The headers of a signed S3 request (AWS Signature Version 4): `headers` (lower-case names, all get signed) plus the
 * date and the signature. `x-amz-content-sha256` must be among them.
 */
export function signS3(method: string, url: URL, headers: Record<string, string>, s3: S3, now = new Date()): Record<string, string> {
  const stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const day = stamp.slice(0, 8);
  const all: Record<string, string> = { ...headers, host: url.host, 'x-amz-date': stamp };
  const names = Object.keys(all).sort();
  const signed = names.join(';');
  const request = [method, url.pathname, '', ...names.map((n) => `${n}:${all[n]!.trim()}`), '', signed, all['x-amz-content-sha256']].join(
    '\n',
  );
  const scope = `${day}/${s3.region}/s3/aws4_request`;
  const key = ['aws4_request', 's3', s3.region, day].reduceRight<string | Buffer>((k, part) => hmac(k, part), `AWS4${s3.secretKey}`);
  const signature = hmac(key, ['AWS4-HMAC-SHA256', stamp, scope, sha256(request)].join('\n')).toString('hex');
  return {
    ...all,
    authorization: `AWS4-HMAC-SHA256 Credential=${s3.accessKey}/${scope},SignedHeaders=${signed},Signature=${signature}`,
  };
}

export function s3Storage(s3: S3): Storage {
  async function call(method: string, id: string, extra: Record<string, string> = {}, body?: Readable): Promise<IncomingMessage> {
    const url = new URL(`${s3.endpoint}/${s3.bucket}/${id}`);
    const headers = signS3(method, url, { 'x-amz-content-sha256': 'UNSIGNED-PAYLOAD' }, s3);
    const answer = await new Promise<IncomingMessage>((ok, fail) => {
      const req = (url.protocol === 'https:' ? https : http).request(url, { method, headers: { ...headers, ...extra } }, ok);
      req.setTimeout(60_000, () => req.destroy(new Error('the file storage does not answer')));
      req.on('error', fail);
      if (body) {
        pipeline(body, req).catch(fail);
      } else {
        req.end();
      }
    });
    if ((answer.statusCode ?? 500) >= 300) {
      let text = '';
      for await (const chunk of answer) {
        text = (text + String(chunk)).slice(0, 500);
      }
      throw new Error(`file storage: ${method} answered ${answer.statusCode} ${text}`);
    }
    return answer;
  }
  return {
    name: `S3 bucket ${s3.bucket} at ${s3.endpoint}`,
    async put(id, body, size) {
      (await call('PUT', id, { 'content-length': String(size) }, body)).resume();
    },
    get: (id, range) => call('GET', id, range ? { range: `bytes=${range.start}-${range.end}` } : {}),
    async remove(id) {
      (await call('DELETE', id)).resume();
    },
  };
}

/** The storage the environment asks for; a half-filled S3 setup stops the server instead of using the folder silently. */
export function storageFromEnv(env: NodeJS.ProcessEnv): Storage {
  if (!env.OVARO_S3_BUCKET) {
    return folderStorage(resolve(env.OVARO_FILES_DIR || 'files'));
  }
  const missing = ['OVARO_S3_ENDPOINT', 'OVARO_S3_ACCESS_KEY', 'OVARO_S3_SECRET_KEY'].filter((key) => !env[key]);
  if (missing.length) {
    throw new Error(`OVARO_S3_BUCKET is set, but not ${missing.join(', ')}`);
  }
  return s3Storage({
    endpoint: env.OVARO_S3_ENDPOINT!.replace(/\/+$/, ''),
    region: env.OVARO_S3_REGION || 'us-east-1',
    bucket: env.OVARO_S3_BUCKET,
    accessKey: env.OVARO_S3_ACCESS_KEY!,
    secretKey: env.OVARO_S3_SECRET_KEY!,
  });
}
