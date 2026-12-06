import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Package by feature (docs/llm-wiki/project-conventions.md):
 * - `src/shared/` is generic and imports no feature,
 * - the UI library `src/shared/ui/` imports nothing from the app, not even other shared code,
 * - plugins – built-in ones and the packages in `plugins/` – import from the app only through `@/plugin-api` and
 *   `@/shared/ui`,
 * - features never import plugins,
 * - the old layer folders do not come back, and barrels exist only at public boundaries.
 */
const SRC = join(__dirname, '../../src');
const IMPORT = /^\s*import\s[^'"]*['"]([^'"]+)['"]/gm;

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return files(path);
    }
    return /\.(ts|vue)$/.test(entry.name) ? [path] : [];
  });
}

function violations(folder: string, allowed: (spec: string) => boolean, root = SRC): string[] {
  return files(join(root, folder)).flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(IMPORT)]
      .map(([, spec]) => spec!)
      .filter((spec) => !allowed(spec))
      .map((spec) => `${relative(SRC, file)} imports ${spec}`),
  );
}

const FEATURES = readdirSync(SRC, { withFileTypes: true })
  .filter((e) => e.isDirectory() && !['shared', 'plugins'].includes(e.name))
  .map((e) => e.name);

describe('import boundaries', () => {
  it('plugins use only @/plugin-api and @/shared/ui from the app', () => {
    const allowed = (spec: string) => !spec.startsWith('@/') || spec === '@/plugin-api' || spec === '@/shared/ui';
    expect(violations('plugins', allowed)).toEqual([]);
    expect(violations('plugins', allowed, join(SRC, '..'))).toEqual([]);
  });

  it('shared code imports no feature', () => {
    expect(violations('shared', (spec) => !spec.startsWith('@/') || spec.startsWith('@/shared/'))).toEqual([]);
  });

  it('the UI library imports nothing from the app', () => {
    expect(violations('shared/ui', (spec) => !spec.startsWith('@/') && !spec.startsWith('../'))).toEqual([]);
  });

  it('features do not import plugins', () => {
    const offenders = FEATURES.flatMap((f) => violations(f, (spec) => !spec.startsWith('@/plugins') && !spec.startsWith('../plugins')));
    expect(offenders).toEqual([]);
  });

  it('no layer folders and no barrels inside features', () => {
    const layerFolders = ['core', 'components', 'composables', 'views', 'utils', 'ui'].filter((d) => FEATURES.includes(d));
    const barrels = FEATURES.flatMap((f) => files(join(SRC, f)))
      .filter((file) => /[\\/]index\.ts$/.test(file))
      .map((file) => relative(SRC, file));
    expect({ layerFolders, barrels }).toEqual({ layerFolders: [], barrels: [] });
  });
});
