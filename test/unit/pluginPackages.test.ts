// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { API_VERSION } from '@/plugin-host/context';

/** Every package in plugins/ is complete: its id, a section of its version in the changelog, a README and an entry. */
const PACKAGES = readdirSync('plugins', { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => e.name);

describe('plugin packages', () => {
  it.each(PACKAGES)('%s has what a release and the portal need', (folder) => {
    const dir = join('plugins', folder);
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as {
      version: string;
      ovaro: { id: string; name: string; apiVersion: number; permissions: string[] };
    };
    expect(pkg.ovaro.id).toBe(folder);
    expect(pkg.ovaro.name).toBeTruthy();
    expect(pkg.ovaro.apiVersion).toBeLessThanOrEqual(API_VERSION);
    expect(Array.isArray(pkg.ovaro.permissions)).toBe(true);
    expect(readFileSync(join(dir, 'CHANGELOG.md'), 'utf8')).toContain(`## [${pkg.version}]`);
    for (const file of ['README.md', 'src/index.ts', 'src/i18n/en.json', 'src/i18n/de.json']) {
      expect(existsSync(join(dir, file)), file).toBe(true);
    }
  });
});
