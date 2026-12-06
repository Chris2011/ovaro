import { describe, expect, it } from 'vitest';
import { checkRequest } from '@/shared/requestGuard';

/** The binding rules of the remote API: this computer only, the app's own origin, others only with the token. */
const local = { host: 'localhost:5173', remoteAddress: '127.0.0.1' };

describe('remote API security', () => {
  it('lets programs on this computer in (no origin), and the app itself', () => {
    expect(checkRequest(local)).toEqual({ ok: true });
    expect(checkRequest({ ...local, remoteAddress: '::1', host: '[::1]:5173' })).toEqual({ ok: true });
    expect(checkRequest({ ...local, origin: 'http://localhost:5173' })).toEqual({ ok: true });
  });

  it('refuses another origin: a web page, or another port of this computer', () => {
    expect(checkRequest({ ...local, origin: 'https://evil.example' })).toMatchObject({ ok: false, status: 403 });
    expect(checkRequest({ ...local, origin: 'http://localhost:3000' })).toMatchObject({ ok: false, status: 403 });
  });

  it('refuses a Host header that does not name this computer (DNS rebinding)', () => {
    expect(checkRequest({ ...local, host: 'rebind.evil.example:5173' })).toMatchObject({ ok: false, status: 403 });
    expect(checkRequest({ ...local, host: undefined })).toMatchObject({ ok: false, status: 403 });
  });

  it('another computer only with the token – and never without one configured', () => {
    const phone = { host: '192.168.1.20:5173', remoteAddress: '192.168.1.42' };
    expect(checkRequest(phone)).toMatchObject({ ok: false, status: 401 });
    expect(checkRequest({ ...phone, authorization: 'Bearer secret' })).toMatchObject({ ok: false, status: 401 });
    expect(checkRequest({ ...phone, authorization: 'Bearer wrong' }, 'secret')).toMatchObject({ ok: false, status: 401 });
    expect(checkRequest({ ...phone, authorization: 'Bearer secret' }, 'secret')).toEqual({ ok: true });
    // the token does not open the door to other origins
    expect(checkRequest({ ...phone, authorization: 'Bearer secret', origin: 'https://evil.example' }, 'secret')).toMatchObject({
      ok: false,
    });
  });

  it('in a container (trusted network) a request from the container network passes – still only for this computer', () => {
    const fromDocker = { host: 'localhost:5173', remoteAddress: '172.17.0.1' };
    expect(checkRequest(fromDocker)).toMatchObject({ ok: false, status: 401 });
    expect(checkRequest(fromDocker, undefined, true)).toEqual({ ok: true });
    expect(checkRequest({ ...fromDocker, host: 'evil.example:5173' }, undefined, true)).toMatchObject({ ok: false, status: 403 });
    expect(checkRequest({ ...fromDocker, origin: 'https://evil.example' }, undefined, true)).toMatchObject({ ok: false });
  });
});
