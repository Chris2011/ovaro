import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ICONS } from '@/shared/ui/icons';

/**
 * Versions stay in step (CONTRIBUTING.md › Releases): the app's version in package.json is the newest section of
 * CHANGELOG.md, every built-in plugin's manifest version the newest section of its own changelog, and every plugin
 * has its row in the plugin table of CHANGELOG.md. `npm run version` keeps them so.
 */
const read = (path: string) => readFileSync(path, 'utf8');
const newest = (changelog: string) => /^## \[([^\]]+)\]/m.exec(changelog)?.[1];
const ROOT = 'src/plugins/builtin';
// Placeholders of planned features have no version of their own.
const plugins = readdirSync(ROOT).filter((folder) => folder !== 'planned');
/** The installable plugin packages in plugins/. */
const packages = readdirSync('plugins').filter((folder) => existsSync(`plugins/${folder}/package.json`));

describe('versions', () => {
  it('the app: package.json, package-lock.json and the newest section of CHANGELOG.md agree', () => {
    const { version } = JSON.parse(read('package.json'));
    expect(JSON.parse(read('package-lock.json')).version).toBe(version);
    expect(newest(read('CHANGELOG.md'))).toBe(version);
  });

  it.each(plugins)('plugin %s: its manifest version is the newest section of its changelog', (folder) => {
    const manifest = /version: '([^']+)'/.exec(read(`${ROOT}/${folder}/index.ts`))?.[1];
    expect(existsSync(`${ROOT}/${folder}/CHANGELOG.md`)).toBe(true);
    expect(newest(read(`${ROOT}/${folder}/CHANGELOG.md`))).toBe(manifest);
  });

  it('every plugin has its row in the plugin table of CHANGELOG.md', () => {
    const changelog = read('CHANGELOG.md');
    expect(plugins.filter((folder) => !changelog.includes(`(\`${folder}\``))).toEqual([]);
  });

  it.each(packages)('package %s: its version is the newest section of its changelog', (folder) => {
    const pkg = JSON.parse(read(`plugins/${folder}/package.json`));
    expect(pkg.ovaro.id).toBe(folder);
    expect(newest(read(`plugins/${folder}/CHANGELOG.md`))).toBe(pkg.version);
  });
});

describe('plugin icons', () => {
  it.each(plugins)('built-in plugin %s names an icon of the app', (folder) => {
    const icon = /manifest:[\s\S]*?icon: '([^']+)'/.exec(read(`${ROOT}/${folder}/index.ts`))?.[1];
    expect(icon && icon in ICONS, `${folder}: icon ${icon}`).toBe(true);
  });

  it.each(packages)('package %s names an icon of the app', (folder) => {
    const icon = JSON.parse(read(`plugins/${folder}/package.json`)).ovaro.icon;
    expect(icon in ICONS, `${folder}: icon ${icon}`).toBe(true);
  });
});
