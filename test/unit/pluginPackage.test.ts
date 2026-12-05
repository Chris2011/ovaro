import { describe, expect, it } from 'vitest';
import { mismatch, packageUrls, parseManifest, unchanged } from '@/plugin-host/pluginPackage';

const base = 'https://app.test/ovaro/plugins';
const manifest = { id: 'acme.timer', name: 'Timer', version: '1.2.0', apiVersion: 1, permissions: ['network'] };

describe('plugin packages', () => {
  it('finds the manifest.json of a folder; a .js address is a single module', () => {
    expect(packageUrls('https://x.test/timer', base)).toEqual({ manifest: 'https://x.test/timer/manifest.json' });
    expect(packageUrls('https://x.test/timer/', base)).toEqual({ manifest: 'https://x.test/timer/manifest.json' });
    expect(packageUrls('timer/manifest.json', `${base}/`)).toEqual({ manifest: 'https://app.test/ovaro/plugins/timer/manifest.json' });
    expect(packageUrls('https://x.test/timer/plugin.mjs', base)).toEqual({ module: 'https://x.test/timer/plugin.mjs' });
  });

  it('checks a manifest and keeps the code inside the folder', () => {
    const at = 'https://x.test/timer/manifest.json';
    expect(parseManifest(manifest, at)).toMatchObject({ id: 'acme.timer', main: 'plugin.js', moduleUrl: 'https://x.test/timer/plugin.js' });
    expect(() => parseManifest({ ...manifest, id: 'Bad Id' }, at)).toThrow('id');
    expect(() => parseManifest({ ...manifest, permissions: ['everything'] }, at)).toThrow('permissions');
    expect(() => parseManifest({ ...manifest, main: '../other/plugin.js' }, at)).toThrow('main');
    expect(() => parseManifest({ ...manifest, main: 'https://evil.test/plugin.js' }, at)).toThrow('main');
  });

  it('installs only what the user saw: same id and version, no right beyond the declared ones', () => {
    const declared = parseManifest(manifest, 'https://x.test/timer/manifest.json');
    expect(mismatch(declared, { ...manifest, permissions: ['network'] } as never)).toBeUndefined();
    expect(mismatch(declared, { ...manifest, permissions: ['network', 'clipboard'] } as never)).toBe('permissions clipboard');
    expect(mismatch(declared, { ...manifest, version: '2.0.0' } as never)).toBe('version 2.0.0');
    expect(unchanged({ id: 'acme.timer', version: '1.2.0', permissions: ['network'] }, declared)).toBe(true);
    expect(unchanged({ id: 'acme.timer', version: '1.2.0', permissions: [] }, declared)).toBe(false);
  });
});
