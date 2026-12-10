// @vitest-environment node
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { folderStorage, s3Storage, signS3, storageFromEnv, type S3, type Storage } from '../../server/storage';

/** Where attached files lie (ADR-011). With OVARO_TEST_S3_ENDPOINT (e.g. a MinIO) the same tests run against a bucket. */
const ENDPOINT = process.env.OVARO_TEST_S3_ENDPOINT;
const s3: S3 = {
  endpoint: ENDPOINT ?? '',
  region: 'us-east-1',
  bucket: `ovaro-test-${Date.now()}`,
  accessKey: process.env.OVARO_TEST_S3_ACCESS_KEY ?? 'testuser',
  secretKey: process.env.OVARO_TEST_S3_SECRET_KEY ?? 'testsecret',
};
const EMPTY = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
let dir = '';

const bytes = (n: number) => Buffer.from(Array.from({ length: n }, (_, i) => i % 251));

describe.each<{ name: string; skip: boolean; make: () => Promise<Storage> }>([
  {
    name: 'a folder',
    skip: false,
    make: async () => folderStorage((dir = await mkdtemp(join(tmpdir(), 'ovaro-files-')))),
  },
  {
    name: 'an S3 bucket',
    skip: !ENDPOINT,
    make: async () => {
      const url = new URL(`${s3.endpoint}/${s3.bucket}`);
      const { host: _host, ...headers } = signS3('PUT', url, { 'x-amz-content-sha256': EMPTY }, s3);
      expect((await fetch(url, { method: 'PUT', headers })).status).toBe(200);
      return s3Storage(s3);
    },
  },
])('files in $name', ({ skip, make }) => {
  let storage: Storage;
  beforeAll(async () => {
    if (!skip) {
      storage = await make();
    }
  });
  afterAll(() => (dir ? rm(dir, { recursive: true, force: true }) : undefined));

  it.skipIf(skip)('come back as they were, whole and in part, until they are removed', async () => {
    const data = bytes(300_000);
    await storage.put('a-file', Readable.from([data.subarray(0, 1000), data.subarray(1000)]), data.length);
    expect((await buffer(await storage.get('a-file'))).equals(data)).toBe(true);
    expect((await buffer(await storage.get('a-file', { start: 10, end: 19 }))).equals(data.subarray(10, 20))).toBe(true);
    await storage.remove('a-file');
    await expect(storage.get('a-file')).rejects.toThrow();
    await storage.remove('a-file');
  });

  it.skipIf(skip)('that arrive incomplete are not kept', async () => {
    const broken = new Readable({
      read() {
        this.push(bytes(100));
        this.destroy(new Error('connection lost'));
      },
    });
    await expect(storage.put('half', broken, 5000)).rejects.toThrow();
    await expect(storage.get('half')).rejects.toThrow();
  });
});

describe('file storage', () => {
  it('leaves no half files in the folder', async () => {
    const at = await mkdtemp(join(tmpdir(), 'ovaro-files-'));
    await expect(folderStorage(at).put('x', Readable.from([bytes(10)]), 11)).rejects.toThrow('incomplete');
    expect(await readdir(at)).toEqual([]);
    await rm(at, { recursive: true });
  });

  it("signs like AWS: the example of its documentation (Signature Version 4, 'GET Object')", () => {
    const headers = signS3(
      'GET',
      new URL('https://examplebucket.s3.amazonaws.com/test.txt'),
      { range: 'bytes=0-9', 'x-amz-content-sha256': EMPTY },
      {
        endpoint: '',
        bucket: '',
        region: 'us-east-1',
        accessKey: 'AKIAIOSFODNN7EXAMPLE',
        secretKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
      },
      new Date('2013-05-24T00:00:00Z'),
    );
    expect(headers.authorization).toBe(
      'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request,SignedHeaders=host;range;x-amz-content-sha256;x-amz-date,Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41',
    );
  });

  it('is the bucket when one is set up, else a folder; half a setup is an error', () => {
    expect(storageFromEnv({ OVARO_FILES_DIR: '/data/files' }).name).toContain('folder');
    expect(() => storageFromEnv({ OVARO_S3_BUCKET: 'b' })).toThrow('OVARO_S3_ENDPOINT');
    expect(
      storageFromEnv({ OVARO_S3_BUCKET: 'b', OVARO_S3_ENDPOINT: 'https://s3.test/', OVARO_S3_ACCESS_KEY: 'k', OVARO_S3_SECRET_KEY: 's' })
        .name,
    ).toBe('S3 bucket b at https://s3.test');
  });
});
